// Test data for local development ONLY: one admin and one user, both with
// the password 123456789, a test house with two bathrooms, and fake falls of
// the last 7 days with heatmaps (until ai-service writes real ones).
// See README.md "Test accounts".
// Run: npm run db:seed:test   (safe to run again: it resets both passwords)
//
// Never run this on the public server. The password is written in the README,
// so anyone could log in. The script refuses to run when NODE_ENV=production.

import { PrismaClient } from '@prisma/client'
import { hashPassword } from 'better-auth/crypto'
import { createTestFall, removeTestFalls } from './test-falls.mjs'

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to create test accounts with NODE_ENV=production.')
  process.exit(1)
}

const PASSWORD = '123456789'

const TEST_ACCOUNTS = [
  {
    role: 'admin',
    username: 'testadmin',
    email: 'testadmin@fallwatch.local',
    fullName: 'แอดมิน ทดสอบ',
    phone: '0800000001',
    address: null,
  },
  {
    role: 'user',
    username: 'testuser',
    email: 'testuser@fallwatch.local',
    fullName: 'ผู้ใช้ ทดสอบ',
    phone: '0800000002',
    address: '1 ถนนทดสอบ ปทุมธานี',
  },
]

const prisma = new PrismaClient()

async function main() {
  const passwordHash = await hashPassword(PASSWORD)

  for (const data of TEST_ACCOUNTS) {
    await prisma.$transaction(async (tx) => {
      // Create it, or put it back the way it was (turned on, same role and details)
      const account = await tx.account.upsert({
        where: { username: data.username },
        create: { ...data, displayUsername: data.username },
        update: { ...data, displayUsername: data.username, isActive: true },
      })
      const credential = await tx.authAccount.findFirst({
        where: { userId: account.id, providerId: 'credential' },
      })
      if (credential) {
        await tx.authAccount.update({
          where: { id: credential.id },
          data: { password: passwordHash },
        })
      } else {
        await tx.authAccount.create({
          data: {
            userId: account.id,
            accountId: String(account.id),
            providerId: 'credential',
            password: passwordHash,
          },
        })
      }
    })
    console.log(`Test ${data.role}: ${data.username} / ${PASSWORD}`)
  }
  const bathrooms = await seedTestHouse()
  await seedTestFalls(bathrooms)
}

// A test house with two bathrooms; testuser lives there and watches the first one.
// Only created if missing, so changes made in the web pages are kept.
const TEST_HOUSE = { name: 'บ้านทดสอบ', address: '1 ถนนทดสอบ ปทุมธานี' }
const TEST_BATHROOMS = [
  { name: 'ห้องน้ำทดสอบ 1', rxMac: '02:00:00:00:00:01' },
  { name: 'ห้องน้ำทดสอบ 2', rxMac: '02:00:00:00:00:02' },
]

async function seedTestHouse() {
  const house =
    (await prisma.house.findFirst({ where: { name: TEST_HOUSE.name } })) ??
    (await prisma.house.create({ data: TEST_HOUSE }))
  const bathrooms = []
  for (const b of TEST_BATHROOMS) {
    bathrooms.push(
      await prisma.bathroom.upsert({
        where: { rxMac: b.rxMac },
        create: { ...b, houseId: house.id },
        update: {},
      })
    )
  }
  const user = await prisma.account.findUniqueOrThrow({ where: { username: 'testuser' } })
  if (user.houseId === null) {
    await prisma.account.update({ where: { id: user.id }, data: { houseId: house.id } })
    await prisma.bathroomWatcher.upsert({
      where: { accountId_bathroomId: { accountId: user.id, bathroomId: bathrooms[0].id } },
      create: { accountId: user.id, bathroomId: bathrooms[0].id },
      update: {},
    })
  }
  console.log(`Test house: ${house.name} (${bathrooms.length} bathrooms)`)
  return bathrooms
}

// Fake falls spread over the last 7 days (Bangkok time), for the dashboard chart,
// history and heatmaps (WA-16, WU-2). Old fake falls are removed first, so each
// run gives a fresh 7 days. Real falls (from ai-service) are never touched.
// [days ago, hour, minute, which bathroom, confidence]
const TEST_FALLS = [
  [0, 9, 12, 0, 0.91],
  [0, 7, 45, 1, 0.84],
  [1, 21, 3, 0, 0.88],
  [1, 14, 30, 0, 0.77],
  [1, 6, 58, 1, 0.95],
  [2, 19, 20, 1, 0.81],
  [3, 22, 41, 0, 0.93],
  [3, 8, 5, 0, 0.72],
  [3, 7, 11, 1, 0.86],
  [3, 5, 47, 1, 0.9],
  [4, 13, 26, 0, 0.79],
  [5, 20, 14, 1, 0.87],
  [5, 6, 33, 0, 0.83],
  [6, 23, 2, 0, 0.96],
  [6, 10, 48, 1, 0.74],
]

/** @param {{ id: number }[]} bathrooms */
async function seedTestFalls(bathrooms) {
  const removed = await removeTestFalls(prisma)
  const now = new Date()
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(now)
  let made = 0
  for (const [i, [daysAgo, hour, minute, room, confidence]] of TEST_FALLS.entries()) {
    const at = new Date(`${today}T00:00:00+07:00`)
    at.setUTCDate(at.getUTCDate() - daysAgo)
    at.setTime(at.getTime() + (hour * 60 + minute) * 60_000)
    if (at > now) continue // later today: not happened yet
    await createTestFall(prisma, {
      bathroomId: bathrooms[room].id,
      detectedAt: at,
      confidence,
      seed: i,
    })
    made += 1
  }
  console.log(`Test falls: ${made} in the last 7 days (removed ${removed} old ones)`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
