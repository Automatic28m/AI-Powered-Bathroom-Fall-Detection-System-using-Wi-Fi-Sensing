"""Checks the Windows training PC before the first run: Python, packages, CUDA GPU, paths, disk.

Run it with check_setup.bat (or: python check_setup.py). It reads the paths from train_nitro.py.
"""

import importlib
import platform
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import train_nitro as cfg  # only reads the path settings; nothing is trained

results = []


def report(ok, name, detail=""):
    results.append(ok)
    print(f"[{'OK' if ok else 'FAIL'}] {name}" + (f": {detail}" if detail else ""))


def warn(name, detail):
    print(f"[WARN] {name}: {detail}")


def check_python():
    v = sys.version_info
    report(v >= (3, 11), "Python", f"{platform.python_version()} (3.12 recommended)")


def check_packages():
    for name, pip in [
        ("numpy", "numpy"),
        ("scipy", "scipy"),
        ("pandas", "pandas"),
        ("matplotlib", "matplotlib"),
        ("serial", "pyserial"),
        ("psutil", "psutil"),
        ("torch", "torch"),
        ("torchvision", "torchvision"),
    ]:
        try:
            m = importlib.import_module(name)
            report(True, f"package {pip}", getattr(m, "__version__", ""))
        except ImportError:
            report(False, f"package {pip}", "not installed, run: pip install -r requirements.txt")


def check_cuda():
    try:
        import torch
    except ImportError:
        return None
    if "+cpu" in torch.__version__ or torch.version.cuda is None:
        report(
            False,
            "PyTorch build",
            f"{torch.__version__} is the CPU build. Reinstall with requirements.txt (CUDA wheel)",
        )
        return None
    report(True, "PyTorch build", f"{torch.__version__}, CUDA {torch.version.cuda}")
    if not torch.cuda.is_available():
        report(
            False,
            "CUDA available",
            "False. Check the NVIDIA driver and that the GPU is not disabled",
        )
        return None
    props = torch.cuda.get_device_properties(0)
    report(
        True,
        "CUDA GPU",
        f"{props.name}, {props.total_memory / 2**30:.1f} GB VRAM, compute {props.major}.{props.minor}",
    )
    if props.total_memory / 2**30 < 3.5:
        warn("VRAM", "less than 4 GB, use batch_size 4 in train_nitro.py")
    return torch


def check_nvidia_smi():
    exe = shutil.which("nvidia-smi")
    if not exe:
        report(False, "nvidia-smi", "not found in PATH (NVIDIA driver missing?)")
        return
    out = subprocess.run(
        [
            exe,
            "--query-gpu=name,driver_version,memory.used,memory.total,temperature.gpu,power.limit",
            "--format=csv,noheader",
        ],
        capture_output=True,
        text=True,
        check=False,
    ).stdout.strip()
    report(bool(out), "nvidia-smi", out)
    used = out.split(",")[2].strip() if out.count(",") >= 5 else ""
    if used.endswith("MiB") and float(used.split()[0]) > 600:
        warn(
            "VRAM in use",
            f"{used} already used by other programs (browser, chat apps). Close them before training",
        )


def check_gpu_run(torch):
    """A real forward and backward pass of the model with the training batch size."""
    import torch.nn.functional as F
    from torchvision.models.video import r2plus1d_18

    batch = cfg.CFG["batch_size"]
    try:
        torch.cuda.reset_peak_memory_stats()
        model = r2plus1d_18(weights=None)
        model.fc = torch.nn.Linear(model.fc.in_features, 2)
        model = model.cuda().train()
        x = torch.randn(batch, 3, 8, cfg.CFG["image_size"], cfg.CFG["image_size"], device="cuda")
        y = torch.zeros(batch, dtype=torch.long, device="cuda")
        scaler = torch.amp.GradScaler("cuda", enabled=cfg.CFG["mixed_precision"])
        for _ in range(3):
            with torch.autocast("cuda", dtype=torch.float16, enabled=cfg.CFG["mixed_precision"]):
                loss = F.cross_entropy(model(x).float(), y)
            scaler.scale(loss).backward()
        torch.cuda.synchronize()
        peak = torch.cuda.max_memory_allocated() / 2**30
        report(
            True,
            f"training step on GPU (batch {batch}, all layers trainable)",
            f"peak {peak:.2f} GB VRAM",
        )
        total = torch.cuda.get_device_properties(0).total_memory / 2**30
        if peak > 0.85 * total:
            warn("VRAM", "close to the limit, lower batch_size to 4 and set accum_steps to 2")
    except torch.cuda.OutOfMemoryError:
        report(
            False,
            f"training step on GPU (batch {batch})",
            "out of memory. Use batch_size 4 and accum_steps 2",
        )
    finally:
        torch.cuda.empty_cache()


def check_paths():
    repo, root, work = Path(cfg.REPO_DIR), Path(cfg.DATASET_ROOT), Path(cfg.WORK_DIR)
    report(repo.is_dir(), "REPO_DIR", str(repo))
    report(
        (repo / "ai" / "service").is_dir() and (repo / "firmware" / "tools").is_dir(),
        "repo has ai/service and firmware/tools",
    )
    report(
        root.is_dir(),
        "DATASET_ROOT",
        str(root) + ("" if root.is_dir() else "  -> run: python prepare_dataset.py"),
    )
    for version, person, folder, trials in cfg.DATASETS:
        path = root / folder.replace("\\", "/")
        n = len(list(path.glob("[!.]*.json"))) if path.is_dir() else 0
        report(n > 0, f"dataset {version} {person} ({folder})", f"{n} json files")
    try:
        work.mkdir(parents=True, exist_ok=True)
        free = shutil.disk_usage(work).free / 2**30
        report(free >= 10, "WORK_DIR free space", f"{free:.0f} GB on {work.drive or work}")
        if work.drive.upper() == "C:":
            warn("WORK_DIR", "is on C:, which is almost full. Use D:")
    except OSError as e:
        report(False, "WORK_DIR", str(e))


def check_service_import():
    sys.path.insert(0, str(Path(cfg.REPO_DIR) / "ai"))
    try:
        from service import dapd, dsp, ingest, pipeline  # noqa: F401

        report(True, "import service (ai/service + firmware csi_serial)")
    except Exception as e:  # noqa: BLE001 - any import problem is reported
        report(False, "import service", repr(e))


def main():
    print("==== Fall detection training PC check ====")
    check_python()
    check_packages()
    torch = check_cuda()
    check_nvidia_smi()
    if torch is not None and torch.cuda.is_available():
        check_gpu_run(torch)
    check_paths()
    check_service_import()
    failed = results.count(False)
    print(
        "\n"
        + (
            "All checks passed. You can run: python train_nitro.py --smoke"
            if not failed
            else f"{failed} check(s) failed. Fix them before training."
        )
    )
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
