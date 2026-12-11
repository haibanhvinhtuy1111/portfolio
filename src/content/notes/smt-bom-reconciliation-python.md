---
slug: smt-bom-reconciliation-python
code: NOTE-01
publishedAt: 2026-11
readMinutes: 4
tags: Python, SMT BOM, Kitting, CSV
title_vi: "Đối chiếu BOM SMT bằng Python: Giảm sai sót trước giờ chuyển mã"
title_en: "Reconciling SMT BOMs with Python Before Line Changeover"
title_zh: "用 Python 在换线前自动核对 SMT 工单 BOM，降低停线风险"
summary_vi: "Cách mình chuẩn hóa bài toán tính hao hụt feeder (%), phát hiện mã thiếu vật tư sớm và xuất báo cáo kitting UTF-8 CSV ổn định."
summary_en: "How a lightweight deterministic Python script models feeder attrition buffers, surfaces kitting shortages early, and outputs Excel-ready CSV reports."
summary_zh: "介绍如何通过轻量 Python 脚本引入飞达损耗系数，在换线备料前提前暴露缺料风险并导出标准 CSV 报表。"
---

## Bài toán thực tế trên dây chuyền SMT

Trước mỗi đợt chuyển mã (changeover), nhân sự vật tư cần đối chiếu hàng chục tới hàng trăm mã linh kiện SMD giữa **Work Order BOM** và **tồn kho cuộn thực tế**. Nếu chỉ dùng công thức nhân thẳng `qty_per_board × build_qty` trong Excel, dây chuyền vẫn rất dễ bị thiếu linh kiện giữa ca vì quên tính **hao hụt feeder** (linh kiện rớt đầu hút, nối băng splice tape, cài đặt đầu máy).

> Một mã linh kiện `0402` thiếu 60 con ở cuối ca có thể làm dừng cả line SMT hàng chục phút nếu không được cảnh báo ngay từ bước chuẩn bị bộ kit.

## Mô hình hóa công thức tính deterministic

Để tránh lệch số giữa các ca sản xuất, mình gói gọn công thức vào hàm thuần và luôn làm tròn lên (`math.ceil`) theo số nguyên:

```python
base_required = item.qty_per_board * build_qty
attrition_qty = math.ceil(base_required * (attrition_pct / 100.0))
total_required = base_required + attrition_qty
balance = item.on_hand_qty - total_required
```

### Phân loại 3 ngưỡng hành động rõ ràng

- **READY**: Tồn kho vượt nhu cầu kèm vùng đệm an toàn trên 10% (hoặc tối thiểu 50 board dự phòng).
- **LOW BUFFER**: Đủ chạy lệnh sản xuất nhưng dư ít, cần báo kho kiểm tra cuộn dự phòng.
- **SHORTAGE**: `balance < 0`, cần bổ sung ngay hoặc chốt lại sản lượng tối đa (`maxBuildableBoards`) trước khi lên line.

## Tránh lỗi hiển thị tiếng Việt khi mở CSV bằng Excel

Khi xuất báo cáo từ Python hoặc trình duyệt, việc thêm ký tự **UTF-8 BOM (`\uFEFF` / `utf-8-sig`)** ở đầu file giúp Microsoft Excel trên máy tính xưởng mở thẳng mà không bị vỡ font dấu tiếng Việt hay ký tự tiếng Trung.
