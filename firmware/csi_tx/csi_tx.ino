/*
 * csi_tx.ino - CSI transmitter (ESP32 / ESP32-S3, Arduino core 3.x)
 *
 * Runs a soft AP and sends a small unicast UDP packet to the paired receiver
 * at TARGET_HZ. The receiver measures CSI on each of those frames.
 *
 * Why unicast with a forced PHY rate: broadcast frames go out at the 1 Mbps
 * DSSS basic rate, which has no OFDM training field, so the receiver gets no
 * CSI at all. Unicast to an associated station, with the rate pinned to MCS0,
 * is always OFDM/HT. (Found in the pre-project, see firmware/README.md.)
 *
 * Changes from the pre-project exp7 sketch:
 *   - The SSID is unique per board: CSI_TX_<last 3 bytes of the AP MAC>.
 *     With one shared SSID, a receiver in one bathroom could join the
 *     transmitter of another bathroom and record the wrong room.
 *   - The receiver's address is forgotten when no station is associated,
 *     so the transmitter stops sending into the void after a receiver drops.
 *   - A '#INFO' line every INFO_EVERY_S seconds with the MAC, SSID and channel.
 *   - The channel is kept in flash (NVS namespace "csi_tx", key "ch"); with
 *     nothing saved it is DEFAULT_CHANNEL. See firmware/docs/channel-select-design.md.
 *
 * Serial (115200): lines starting with '#' are info; 'STAT,...' once a second.
 * Command: 'SCAN' + newline listens on ch 1/6/11, moves to the least busy one
 * and saves it. Do it once per room at installation, never while recording.
 */

#include <WiFi.h>
#include <WiFiUdp.h>
#include <esp_wifi.h>
#include <esp_wifi_default.h>
#include <esp_netif.h>
#include <esp_private/wifi.h>
#include <esp_timer.h>
#include <lwip/sockets.h>
#include <Preferences.h>
#include <atomic>

// ------------------------------------------------------------------ config
#define SSID_PREFIX     "CSI_TX_"
#define AP_PASS         "12345678"
#define DEFAULT_CHANNEL 6        // used until a scan saves another one
#define PING_PORT       4444
#define HELLO_PORT      4445
#define TARGET_HZ       100
#define SERIAL_BAUD     115200
#define INFO_EVERY_S    10
#define SCAN_LISTEN_MS  1000     // per channel, when choosing a channel
#define BOOT_PIN        0        // BOOT button, active low
#define BOOT_HOLD_MS    3000     // hold this long (after boot) to scan
#define LED_PIN         48       // WS2812 RGB LED marked "48" on the board
#define LED_LEVEL       12       // 0-255, kept dim for a bathroom

static const uint32_t PERIOD_US = 1000000UL / TARGET_HZ;

static WiFiUDP udp_hello;

static char      ap_ssid[20];
static uint8_t   ap_mac[6];
static IPAddress rx_addr;
static uint8_t   cur_channel = DEFAULT_CHANNEL;
static Preferences prefs;
static std::atomic<bool>     have_rx{false};
static std::atomic<bool>     scanning{false};
static std::atomic<uint32_t> rx_ip_u32{0};

static std::atomic<uint32_t> sent_ok{0}, sent_fail{0};
static uint32_t hello_rx = 0, t_stat_ms = 0, uptime_s = 0;
static TaskHandle_t       ping_task_handle = NULL;
static esp_timer_handle_t ping_timer = NULL;
static int                ping_sock = -1;

static void print_info() {
  Serial.printf("#INFO,fw=csi_tx,tx_mac=%02x:%02x:%02x:%02x:%02x:%02x,ssid=%s,ch=%d,hz=%d\n",
                ap_mac[0], ap_mac[1], ap_mac[2], ap_mac[3], ap_mac[4], ap_mac[5],
                ap_ssid, cur_channel, TARGET_HZ);
}

static bool valid_channel(uint8_t ch) { return ch == 1 || ch == 6 || ch == 11; }

// Channel saved by the last scan, or DEFAULT_CHANNEL
static uint8_t load_channel() {
  prefs.begin("csi_tx", true);
  uint8_t ch = prefs.getUChar("ch", DEFAULT_CHANNEL);
  prefs.end();
  return valid_channel(ch) ? ch : DEFAULT_CHANNEL;
}

static void save_channel(uint8_t ch) {
  prefs.begin("csi_tx", false);
  prefs.putUChar("ch", ch);
  prefs.end();
}

// (Re)starts the soft AP on `ch` with the settings CSI needs and rebinds the
// UDP sockets. Also used after a scan, which leaves the radio in STA mode.
static void start_ap(uint8_t ch) {
  cur_channel = ch;
  WiFi.mode(WIFI_AP);
  WiFi.softAP(ap_ssid, AP_PASS, ch, 0);
  esp_wifi_set_bandwidth(WIFI_IF_AP, WIFI_BW_HT20);
  esp_wifi_set_ps(WIFI_PS_NONE);

  // Pin the PHY rate to MCS0 so every frame is OFDM/HT and carries an LTF
  esp_err_t r = esp_wifi_config_80211_tx_rate(WIFI_IF_AP, WIFI_PHY_RATE_MCS0_LGI);
  Serial.printf("# force tx rate MCS0_LGI -> %s\n", r == ESP_OK ? "ok" : "FAILED");
  if (r != ESP_OK) Serial.println("# WARNING: rate not forced, CSI may not be generated");

  udp_hello.stop();
  udp_hello.begin(HELLO_PORT);
}

static void ping_timer_cb(void *arg) {
  (void)arg;
  if (ping_task_handle) xTaskNotifyGive(ping_task_handle);
}

static void ping_task(void *arg) {
  (void)arg;
  static const char payload[8] = {'C', 'S', 'I', '_', 'P', 'I', 'N', 'G'};
  struct sockaddr_in dest = {};
  dest.sin_family = AF_INET;
  dest.sin_port   = htons(PING_PORT);

  for (;;) {
    ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
    if (!have_rx.load(std::memory_order_acquire) || scanning.load(std::memory_order_acquire)) {
      continue;
    }
    if (ping_sock < 0) {
      ping_sock = lwip_socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
      if (ping_sock < 0) {
        sent_fail++;
        continue;
      }
    }
    dest.sin_addr.s_addr = rx_ip_u32.load(std::memory_order_relaxed);
    int r = lwip_sendto(ping_sock, payload, sizeof(payload), MSG_DONTWAIT,
                        (struct sockaddr *)&dest, sizeof(dest));
    if (r == (int)sizeof(payload)) sent_ok++;
    else sent_fail++;
  }
}

// ------------------------------------------------------------------ status LED
// RGB LED "48" on the board. Never plain green: the power LED is green.
//   yellow, slow blink  AP up, no receiver yet (the BOOT button may be held now)
//   blue, steady        receiver joined, sending at TARGET_HZ
//   purple, steady      scanning
//   white, N blinks     channel N chosen
enum : uint8_t { LED_OFF, LED_YELLOW, LED_BLUE, LED_PURPLE, LED_WHITE };
static uint8_t     led_now = LED_OFF;
static bool        led_written = false;

static void led_set(uint8_t c) {   // c: one of LED_*
  if (led_written && c == led_now) return;      // write only on change
  const uint8_t L = LED_LEVEL;
  switch (c) {
    case LED_YELLOW: rgbLedWrite(LED_PIN, L, L, 0); break;
    case LED_BLUE:   rgbLedWrite(LED_PIN, 0, 0, L); break;
    case LED_PURPLE: rgbLedWrite(LED_PIN, L, 0, L); break;
    case LED_WHITE:  rgbLedWrite(LED_PIN, L, L, L); break;
    default:         rgbLedWrite(LED_PIN, 0, 0, 0); break;
  }
  led_now = c;
  led_written = true;
}

static void update_led() {
  if (have_rx) led_set(LED_BLUE);
  else led_set((millis() / 500) % 2 ? LED_YELLOW : LED_OFF);
}

// Blocks for N x 500 ms; only called right after a scan, with no receiver
static void blink_channel(uint8_t ch) {
  for (uint8_t i = 0; i < ch; i++) {
    led_set(LED_WHITE);
    delay(250);
    led_set(LED_OFF);
    delay(250);
  }
}

// ------------------------------------------------------------------ channel scan
// How busy a channel is: the airtime of every frame heard while listening,
// estimated from its length and PHY rate. Counting APs is the wrong measure:
// an idle AP costs nothing, one busy neighbour fills the channel.

// Mbit/s x10 by wifi_phy_rate_t code (non-HT); 0 = unused code
static const uint16_t LEGACY_MBPS_X10[16] = {10, 20, 55, 110, 0, 20, 55, 110,
                                             480, 240, 120, 60, 540, 360, 180, 90};
// Mbit/s x10 for HT MCS 0-7, 20 MHz, long guard interval
static const uint16_t HT_MBPS_X10[8] = {65, 130, 195, 260, 390, 520, 585, 650};
static std::atomic<uint32_t> heard_airtime_us{0};

static uint32_t frame_airtime_us(const wifi_pkt_rx_ctrl_t &c) {
  uint32_t mbps_x10 = 0;
  if (c.sig_mode == 0) {
    mbps_x10 = LEGACY_MBPS_X10[c.rate & 0x0F];
  } else if (c.sig_mode == 1) {
    mbps_x10 = HT_MBPS_X10[c.mcs % 8] * (c.mcs / 8 + 1);   // MCS 8-15: two streams
    if (c.cwb) mbps_x10 *= 2;
  }
  if (mbps_x10 == 0) mbps_x10 = 10;                        // unknown: assume 1 Mbit/s
  return 20 + (uint32_t)c.sig_len * 80 / mbps_x10;         // 20 us preamble
}

// Runs in the Wi-Fi driver task: count only
static void promisc_cb(void *buf, wifi_promiscuous_pkt_type_t type) {
  const wifi_promiscuous_pkt_t *p = (const wifi_promiscuous_pkt_t *)buf;
  heard_airtime_us += frame_airtime_us(p->rx_ctrl);
}

// Listens on 1, 6 and 11, moves the AP to the least busy one and saves it.
// The receiver loses the link while this runs and rejoins on the new channel.
static uint8_t scan_quietest() {
  static const uint8_t CHANNELS[3] = {1, 6, 11};
  uint8_t busy[3];

  Serial.printf("# SCAN: listening %d ms per channel\n", SCAN_LISTEN_MS);
  led_set(LED_PURPLE);
  scanning = true;
  have_rx  = false;
  esp_wifi_internal_set_fix_rate(WIFI_IF_AP, false, WIFI_PHY_RATE_MCS0_LGI);
  vTaskDelay(pdMS_TO_TICKS(20));  // let ping_task finish any in-flight send before closing socket
  if (ping_sock >= 0) {
    lwip_close(ping_sock);
    ping_sock = -1;
  }
  WiFi.softAPdisconnect(false);   // keep the radio on: turning it off and back on logs "netstack cb reg failed"
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();

  wifi_promiscuous_filter_t filt = {.filter_mask = WIFI_PROMIS_FILTER_MASK_ALL};
  esp_wifi_set_promiscuous_filter(&filt);
  esp_wifi_set_promiscuous_rx_cb(&promisc_cb);
  esp_wifi_set_promiscuous(true);
  for (int i = 0; i < 3; i++) {
    esp_wifi_set_channel(CHANNELS[i], WIFI_SECOND_CHAN_NONE);
    heard_airtime_us = 0;
    delay(SCAN_LISTEN_MS);
    uint32_t pct = heard_airtime_us.load() / (SCAN_LISTEN_MS * 10UL);
    busy[i] = pct > 100 ? 100 : (uint8_t)pct;
    Serial.printf("# ch %2d: busy %u %%\n", CHANNELS[i], busy[i]);
  }
  esp_wifi_set_promiscuous(false);

  // Least busy wins; on a tie stay where we are if we can, else the lowest
  int best = 0;
  for (int i = 1; i < 3; i++) {
    if (busy[i] < busy[best] ||
        (busy[i] == busy[best] && CHANNELS[i] == cur_channel)) best = i;
  }
  uint8_t ch = CHANNELS[best];
  save_channel(ch);
  start_ap(ch);
  scanning = false;
  Serial.printf("# SCAN: chose ch %d, saved\n", ch);
  print_info();
  blink_channel(ch);
  return ch;
}

// ------------------------------------------------------------------ BOOT button
// GPIO0 doubles as the strapping pin: held at power-up it still enters
// download mode. Here it only counts once the sketch runs, and a press that
// was already down at boot is ignored until it is released.
static bool     boot_armed = false, boot_fired = false;
static uint32_t boot_low_since_ms = 0;

static void poll_boot_button() {
  if (digitalRead(BOOT_PIN) == HIGH) {
    boot_armed = true;
    boot_fired = false;
    boot_low_since_ms = 0;
    return;
  }
  if (!boot_armed || boot_fired) return;
  uint32_t now = millis();
  if (boot_low_since_ms == 0) {
    boot_low_since_ms = now | 1;          // never 0 while held
  } else if (now - boot_low_since_ms >= BOOT_HOLD_MS) {
    boot_fired = true;                    // once per press
    Serial.println("# BOOT held: scanning");
    scan_quietest();
  }
}

// ------------------------------------------------------------------ serial commands
static char    cmd_buf[16];
static uint8_t cmd_len = 0;

// "SCAN" + newline: pick the quietest channel (CR is ignored, so CRLF works)
static void poll_serial_commands() {
  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\r') continue;
    if (c != '\n') {
      if (cmd_len < sizeof(cmd_buf) - 1) cmd_buf[cmd_len++] = c;
      continue;
    }
    cmd_buf[cmd_len] = 0;
    cmd_len = 0;
    if (strcmp(cmd_buf, "SCAN") == 0) scan_quietest();
    else if (cmd_buf[0]) Serial.printf("# unknown command: %s\n", cmd_buf);
  }
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(300);
  Serial.println();
  pinMode(BOOT_PIN, INPUT_PULLUP);

  // Re-initialize Wi-Fi with TX A-MPDU disabled so esp_wifi_internal_set_fix_rate()
  // can lock UDP data frames to MCS0 (prevents MCS6/7 <-> MCS5 +1 dB TX power steps).
  WiFi.mode(WIFI_AP);
  esp_wifi_stop();
  esp_wifi_deinit();
  wifi_init_config_t wcfg = WIFI_INIT_CONFIG_DEFAULT();
  wcfg.ampdu_tx_enable = 0;
  esp_wifi_init(&wcfg);
  esp_wifi_set_storage(WIFI_STORAGE_RAM);
  esp_netif_t *ap_ni = esp_netif_get_handle_from_ifkey("WIFI_AP_DEF");
  if (ap_ni) esp_netif_attach_wifi_ap(ap_ni);
  esp_wifi_set_default_wifi_ap_handlers();
  esp_wifi_set_mode(WIFI_MODE_AP);
  esp_wifi_start();
  esp_wifi_get_mac(WIFI_IF_AP, ap_mac);
  snprintf(ap_ssid, sizeof(ap_ssid), SSID_PREFIX "%02X%02X%02X", ap_mac[3], ap_mac[4], ap_mac[5]);

  start_ap(load_channel());

  print_info();
  Serial.printf("# ap ip = %s, waiting for HELLO from the receiver\n",
                WiFi.softAPIP().toString().c_str());
  Serial.println("# STAT,uptime_s,sent/s,fail/s,sta,rx_ip");

  t_stat_ms = millis();

  // Dedicated high-priority task woken by hardware esp_timer at exact 100 Hz
  xTaskCreatePinnedToCore(ping_task, "csi_ping", 4096, NULL, 5, &ping_task_handle, 1);
  esp_timer_create_args_t targs = {};
  targs.callback = &ping_timer_cb;
  targs.name     = "csi_ping_tmr";
  esp_timer_create(&targs, &ping_timer);
  esp_timer_start_periodic(ping_timer, PERIOD_US);
}

void loop() {
  poll_serial_commands();
  poll_boot_button();
  update_led();

  // HELLO tells us the receiver's IP, so we can unicast to it
  int sz = udp_hello.parsePacket();
  if (sz > 0) {
    char b[32];
    int n = udp_hello.read(b, sizeof(b) - 1);
    b[n > 0 ? n : 0] = 0;
    IPAddress from = udp_hello.remoteIP();
    if (!have_rx.load() || from != rx_addr) {
      rx_addr = from;
      rx_ip_u32.store((uint32_t)from, std::memory_order_relaxed);
      have_rx.store(true, std::memory_order_release);
      esp_err_t fr = esp_wifi_internal_set_fix_rate(WIFI_IF_AP, true, WIFI_PHY_RATE_MCS0_LGI);
      Serial.printf("# receiver found at %s (fix_rate MCS0 -> %s)\n",
                    rx_addr.toString().c_str(), esp_err_to_name(fr));
    }
    hello_rx++;
  }

  uint32_t now_ms = millis();
  if (now_ms - t_stat_ms >= 1000) {
    t_stat_ms += 1000;
    uptime_s++;

    int sta = WiFi.softAPgetStationNum();
    // A receiver that left will rejoin and send HELLO again; until then don't send
    if (sta == 0 && have_rx.load()) {
      have_rx.store(false, std::memory_order_release);
      esp_wifi_internal_set_fix_rate(WIFI_IF_AP, false, WIFI_PHY_RATE_MCS0_LGI);
      Serial.println("# receiver left, waiting for HELLO");
    }

    uint32_t s = sent_ok.exchange(0);
    uint32_t f = sent_fail.exchange(0);
    Serial.printf("STAT,%lu,%lu,%lu,%d,%s\n",
                  (unsigned long)uptime_s, (unsigned long)s, (unsigned long)f, sta,
                  have_rx.load() ? rx_addr.toString().c_str() : "none");

    if (uptime_s % INFO_EVERY_S == 0) print_info();
  }

  vTaskDelay(pdMS_TO_TICKS(5));
}
