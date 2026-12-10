#!/usr/bin/env python3
"""SMT BOM Reconciliation & Kitting Readiness CLI.

Cross-checks an SMT Work Order Bill of Materials (BOM) against warehouse
reel stock with configurable feeder attrition allowance, then outputs either
an operator-ready summary table or an Excel-compatible CSV report.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


@dataclass(frozen=True)
class BomItem:
    part_number: str
    description: str
    package: str
    feeder_slot: str
    qty_per_board: int
    on_hand_qty: int
    reel_size: int


@dataclass(frozen=True)
class ReconciledLine:
    item: BomItem
    total_required: int
    balance: int
    reels_needed: int
    status: str  # READY | LOW_BUFFER | SHORTAGE


def reconcile_line(item: BomItem, build_qty: int, attrition_pct: float) -> ReconciledLine:
    base_required = item.qty_per_board * build_qty
    attrition_qty = math.ceil(base_required * (attrition_pct / 100.0))
    total_required = base_required + attrition_qty
    balance = item.on_hand_qty - total_required
    reels_needed = math.ceil(total_required / max(item.reel_size, 1))

    if balance < 0:
        status = "SHORTAGE"
    elif balance < max(math.ceil(total_required * 0.10), item.qty_per_board * 50):
        status = "LOW_BUFFER"
    else:
        status = "READY"

    return ReconciledLine(
        item=item,
        total_required=total_required,
        balance=balance,
        reels_needed=reels_needed,
        status=status,
    )


def load_bom_json(path: Path) -> tuple[dict, list[BomItem]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    items = [
        BomItem(
            part_number=row["partNumber"],
            description=row["description"],
            package=row["package"],
            feeder_slot=row["feederSlot"],
            qty_per_board=int(row["qtyPerBoard"]),
            on_hand_qty=int(row["onHandQty"]),
            reel_size=int(row["reelSize"]),
        )
        for row in payload["components"]
    ]
    return payload, items


def export_csv(lines: Iterable[ReconciledLine], out_path: Path) -> None:
    with out_path.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.writer(handle)
        writer.writerow([
            "PartNumber", "Package", "Feeder", "Required",
            "OnHand", "Balance", "ReelsNeeded", "Status",
        ])
        for line in lines:
            writer.writerow([
                line.item.part_number,
                line.item.package,
                line.item.feeder_slot,
                line.total_required,
                line.item.on_hand_qty,
                line.balance,
                line.reels_needed,
                line.status,
            ])


def main() -> None:
    default_bom = Path(__file__).resolve().parents[2] / "src" / "data" / "bomSample.json"
    parser = argparse.ArgumentParser(description="Reconcile SMT BOM against warehouse stock.")
    parser.add_argument("--bom", type=Path, default=default_bom, help="Path to BOM JSON file")
    parser.add_argument("--qty", type=int, help="Target PCB build quantity")
    parser.add_argument("--attrition", type=float, help="SMT feeder attrition percentage")
    parser.add_argument("--csv", type=Path, help="Optional output path for CSV kitting report")
    args = parser.parse_args()

    meta, items = load_bom_json(args.bom)
    build_qty = args.qty if args.qty is not None else int(meta["defaultBuildQty"])
    attrition_pct = args.attrition if args.attrition is not None else float(meta["defaultAttritionPct"])

    results = [reconcile_line(item, build_qty, attrition_pct) for item in items]

    print(f"Work Order: {meta['workOrder']} | Line: {meta['line']} | Build: {build_qty} pcs (+{attrition_pct}%)")
    print("-" * 82)
    print(f"{'PART NUMBER':<20} {'FEEDER':<8} {'REQ':>8} {'ON-HAND':>9} {'BALANCE':>9} {'STATUS':<11}")
    print("-" * 82)
    for line in results:
        print(
            f"{line.item.part_number:<20} {line.item.feeder_slot:<8} "
            f"{line.total_required:>8,} {line.item.on_hand_qty:>9,} "
            f"{line.balance:>+9,} {line.status:<11}"
        )

    if args.csv:
        export_csv(results, args.csv)
        print(f"\nExported kitting report to {args.csv}")


if __name__ == "__main__":
    main()
