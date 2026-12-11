---
slug: offline-first-payroll-pwa
code: NOTE-02
publishedAt: 2026-11
readMinutes: 3
tags: PWA, LocalStorage, Mobile UX, Chart.js
title_vi: "Thiết kế Web App chấm công offline-first cho nhân sự sản xuất"
title_en: "Designing Offline-First Mobile Payroll Web Apps for Shift Workers"
title_zh: "面向一线倒班员工的离线优先（Offline-First）考勤计薪 Web 应用实践"
summary_vi: "Những nguyên tắc thực dụng khi xây Chấm Công Linko và Dobest Salary Pro: mở tức thì, lưu cục bộ không cần đăng nhập và thao tác một tay."
summary_en: "Practical UX decisions behind Attendance Tracker and Dobest Salary Pro: instant startup, zero-login LocalStorage persistence, and single-thumb ergonomics."
summary_zh: "分享开发考勤打卡与 Dobest Salary Pro 时的务实经验：免登录本地持久化、单手操作布局与弱网离线可靠运行。"
---

## Tại sao không bắt người dùng đăng nhập?

Trong môi trường nhà máy, anh chị em thường tranh thủ 2–3 phút giờ nghỉ ca hoặc lúc chờ xe để ghi nhanh giờ tăng ca hôm nay. Nếu ứng dụng bắt tạo tài khoản, chờ tải bundle nặng hoặc mất kết nối Wi-Fi là trắng màn hình, họ sẽ quay lại dùng giấy note ngay lập tức.

> Tốc độ mở trang dưới 1 giây và hoạt động bình thường khi tắt 4G quan trọng hơn mọi hiệu ứng trang trí phức tạp.

## 3 nguyên tắc mình áp dụng vào sản phẩm

- **Local-First với `LocalStorage`**: Mọi bản ghi ngày công, ca đêm (+30%), hệ số tăng ca 1.5x / 2.0x được lưu thẳng trên máy người dùng — vừa riêng tư tuyệt đối, vừa không tốn chi phí duy trì database.
- **Tách rõ công thức tính lương**: Tách biệt lương cơ bản, phụ cấp chuyên cần, phụ cấp ca đêm, giờ tăng ca và khoản khấu trừ để người dùng đối chiếu từng dòng với phiếu lương công ty.
- **Kiểm soát lỗi định dạng trên trình duyệt di động**: Luôn chuẩn hóa chuỗi nhập liệu và viết dữ liệu JSON có kiểm tra `try/catch` để tránh lỗi hỏng dữ liệu cục bộ khi trình duyệt bị đóng đột ngột.

```ts
function safePersist<T>(key: string, payload: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}
```

## Kết quả thực tế

Nhờ giữ kiến trúc nhẹ, triển khai tĩnh trên Vercel kèm chế độ tối (Dark Mode) dễ nhìn sau ca đêm, cả hai công cụ chấm công và tính lương đều mở mượt ngay cả trên các dòng điện thoại phổ thông.
