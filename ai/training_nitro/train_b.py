"""Trains window variant B (see VARIANTS in train_nitro.py).

python train_b.py                      three seeds (42 43 44)
python train_b.py --smoke              quick check of the setup
python train_b.py --seeds 42           one seed; every train_nitro.py option works
"""

import sys

import train_nitro

if __name__ == "__main__":
    extra = sys.argv[1:]
    seeds = [] if "--seeds" in extra or "--smoke" in extra else ["--seeds", "42", "43", "44"]
    sys.argv = [sys.argv[0], "--variant", "B", *seeds, *extra]
    train_nitro.main()
