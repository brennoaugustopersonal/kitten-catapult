import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import build_kittens
import build_mice
import build_props
import build_slingshot


if __name__ == "__main__":
    build_kittens.build()
    build_mice.build()
    build_slingshot.build()
    build_props.build()
