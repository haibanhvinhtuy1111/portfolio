//! High-throughput SMT BOM Reconciliation & Feeder Attrition Engine (Rust -> WebAssembly)
//!
//! Exports compact C-ABI numeric functions callable directly from browser Web Workers
//! via `WebAssembly.instantiateStreaming` with zero runtime dependencies.

/// Compute total component demand including ceiling-rounded SMT feeder attrition.
/// `attrition_bps` uses basis points (e.g., 150 = 1.50%).
#[no_mangle]
pub extern "C" fn reconcile_required(
    qty_per_board: u32,
    build_qty: u32,
    attrition_bps: u32,
) -> u32 {
    let base = (qty_per_board as u64) * (build_qty as u64);
    let attrition_num = base * (attrition_bps as u64);
    let attrition = (attrition_num + 9_999) / 10_000;
    let total = base + attrition;
    if total > u32::MAX as u64 {
        u32::MAX
    } else {
        total as u32
    }
}

/// Evaluate kitting status code:
/// 0 = READY, 1 = LOW_BUFFER, 2 = SHORTAGE
#[no_mangle]
pub extern "C" fn classify_status(
    qty_per_board: u32,
    on_hand_qty: u32,
    total_required: u32,
) -> u32 {
    if on_hand_qty < total_required {
        return 2;
    }
    let balance = on_hand_qty - total_required;
    let ten_pct = (total_required as u64 * 10 + 99) / 100;
    let fifty_boards = (qty_per_board as u64) * 50;
    let low_threshold = if ten_pct > fifty_boards {
        ten_pct
    } else {
        fifty_boards
    };

    if (balance as u64) < low_threshold {
        1
    } else {
        0
    }
}

/// Deterministic batch SMT BOM stress benchmark executed inside WASM linear compute.
/// Processes `line_count` synthetic SMD BOM lines and returns shortage count checksum.
#[no_mangle]
pub extern "C" fn benchmark_batch_reconcile(
    line_count: u32,
    build_qty: u32,
    attrition_bps: u32,
) -> u32 {
    let mut shortages: u32 = 0;
    let mut i: u32 = 0;
    while i < line_count {
        let qty_per_board = (i % 16) + 1;
        let on_hand = ((i.wrapping_mul(2_654_435_761) >> 16) % 24_000) + 500;
        let req = reconcile_required(qty_per_board, build_qty, attrition_bps);
        if classify_status(qty_per_board, on_hand, req) == 2 {
            shortages = shortages.wrapping_add(1);
        }
        i += 1;
    }
    shortages
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_required_with_ceiling_attrition() {
        // 12 pcs/board * 1200 boards = 14,400; +1.5% (150 bps) = +216 => 14,616
        assert_eq!(reconcile_required(12, 1200, 150), 14_616);
        assert_eq!(reconcile_required(1, 1200, 150), 1_218);
    }

    #[test]
    fn classifies_ready_low_buffer_and_shortage() {
        assert_eq!(classify_status(12, 18_500, 14_616), 0); // READY
        assert_eq!(classify_status(8, 10_200, 9_744), 1); // LOW_BUFFER
        assert_eq!(classify_status(1, 1_140, 1_218), 2); // SHORTAGE
    }

    #[test]
    fn batch_benchmark_produces_deterministic_shortage_checksum() {
        let a = benchmark_batch_reconcile(10_000, 1_200, 150);
        let b = benchmark_batch_reconcile(10_000, 1_200, 150);
        assert_eq!(a, b);
        assert!(a > 0 && a < 10_000);
    }
}
