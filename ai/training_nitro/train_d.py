"""Trains window variant D (see VARIANTS in train_nitro.py).

python train_d.py                      three seeds (42 43 44)
python train_d.py --smoke              quick check of the setup
python train_d.py --seeds 42           one seed; every train_nitro.py option works
"""

import sys

import train_nitro

if __name__ == "__main__":
    extra = sys.argv[1:]
    seeds = [] if "--seeds" in extra or "--smoke" in extra else ["--seeds", "42", "43", "44"]
    sys.argv = [sys.argv[0], "--variant", "D", *seeds, *extra]
    train_nitro.main()
