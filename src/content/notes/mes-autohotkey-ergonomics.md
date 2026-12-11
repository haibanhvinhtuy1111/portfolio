---
slug: mes-autohotkey-ergonomics
code: NOTE-03
publishedAt: 2026-12
readMinutes: 3
tags: AutoHotkey v2, MES / ERP, Automation
title_vi: "Thiết kế macro AutoHotkey v2 an toàn cho nhập liệu MES/ERP"
title_en: "Building Safe, Maintainable AutoHotkey v2 Macros for MES/ERP Entry"
title_zh: "为工厂 MES/ERP 表单录入设计安全可维护的 AutoHotkey v2 自动化宏"
summary_vi: "Cách tránh gửi phím nhầm cửa sổ, kiểm tra định dạng clipboard và thêm nút tạm dừng nhanh khi tự động hóa thao tác nhập liệu nhà máy."
summary_en: "Preventing accidental keystrokes outside MES windows via clipboard validation, deterministic tab pacing, and a one-key suspend toggle."
summary_zh: "总结工厂桌面宏开发的关键安全实践：剪贴板字段校验、可控按键节拍与一键暂停开关，防止误触其他窗口。"
---

## Rủi ro lớn nhất của macro bàn phím là gì?

Macro tự động gõ phím giúp tiết kiệm hàng trăm lần nhấn `Tab` và `Enter` mỗi ca khi nhập mã cuộn linh kiện lên hệ thống MES/ERP. Tuy nhiên, rủi ro lớn nhất là **gõ nhầm dữ liệu vào sai cửa sổ** hoặc dữ liệu clipboard bị thiếu cột.

> Tự động hóa tốt không chỉ chạy nhanh — mà phải **dừng an toàn** ngay khi dữ liệu đầu vào bất thường.

## Các cơ chế bảo vệ bắt buộc trong script

- **Kiểm tra cấu trúc Clipboard trước khi gõ**: Tách chuỗi theo ký tự `Tab` (`PartNo`, `ReelLot`, `Qty`); nếu thiếu đủ 3 trường thì hiển thị `ToolTip` cảnh báo và dừng ngay.
- **Làm sạch số lượng bằng Regex**: Lọc bỏ ký tự thừa ngoài chữ số trước khi điền vào ô `Qty` để tránh lỗi nhập liệu trên form ERP.
- **Độ trễ ổn định (`StepDelayMs := 85`)**: Hệ thống MES cũ đôi khi phản hồi chậm sau phím `Tab`; thêm nhịp chờ 85ms giúp dữ liệu không bị nhảy lệch ô.
- **Phím tắt tạm dừng tức thì (`Ctrl+Alt+P`)**: Cho phép tắt/bật nhanh toàn bộ hotkey khi chuyển sang gõ tin nhắn hay soạn báo cáo.

```ahk
fields := StrSplit(Trim(A_Clipboard), "`t")
if (fields.Length < 3) {
    ToolTip("Expected 3 tab-separated fields: PartNo, ReelLot, Qty")
    SetTimer(() => ToolTip(), -2200)
    return
}
```

## Kết hợp cùng Python tạo thành quy trình khép kín

Python chuẩn hóa bảng BOM và danh sách cuộn cần cấp phát, sau đó người vận hành chỉ cần copy từng dòng và bấm `Ctrl+Alt+K` để hoàn tất xác nhận lên hệ thống MES với độ chính xác đồng nhất.
