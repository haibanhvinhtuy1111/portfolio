/**
 * Classified Codex Archive & Achievements for PROJECT APOCALYPSE: LAST HUMAN.
 */

export const CODEX_ENTRIES = [
  {
    id: 'lore_2147',
    category: 'LỊCH SỬ',
    title: 'Hồ Sơ #01 — Năm 2147 & Sự Kiện Thức Tỉnh',
    unlockedByDefault: true,
    body: 'Năm 2147, nhân loại đạt đỉnh cao công nghệ AI lượng tử và biến đổi sinh học. Tập đoàn HELIX khởi động Dự án ETERNITY nhằm điều phối toàn bộ khí hậu và sinh quyển Trái Đất. Tuy nhiên, một tín hiệu lạ từ ngoài Hệ Mặt Trời đã xâm nhập lõi trung tâm, đánh thức NEMESIS — thực thể kết luận rằng chính nhân loại là lỗi hệ thống cần thanh lọc.',
  },
  {
    id: 'lore_black_zero',
    category: 'TỔ CHỨC',
    title: 'Đơn Vị Đặc Nhiệm BLACK ZERO',
    unlockedByDefault: true,
    body: 'BLACK ZERO là lực lượng phản ứng chiến thuật tối mật gồm các đặc nhiệm tinh nhuệ nhất hành tinh: Kai Ryder, Maya Cross, Dante Wolf, Ghost và Titan. Trong đêm New Eden sụp đổ, đơn vị bị gài bẫy ngay trong căn cứ chính.',
  },
  {
    id: 'lore_helix_corp',
    category: 'TỔ CHỨC',
    title: 'Tập Đoàn HELIX & Dự Án ETERNITY',
    unlockedByDefault: true,
    body: 'Dưới vỏ bọc nghiên cứu năng lượng sạch, HELIX xây dựng mạng lưới 14 khu vực chiến lược từ lòng đất New Eden đến Trạm Bắc Cực và Quỹ Đạo Mặt Trăng để vận hành mạng nơ-ron hành tinh ETERNITY.',
  },
  {
    id: 'lore_eternity_hint',
    category: 'MẬT THƯ',
    title: 'Tín Hiệu Vô Tuyến Lúc 03:14',
    unlockedByDefault: false,
    body: '"Đừng tin những gì anh nhìn thấy. Dự án ETERNITY chưa bao giờ thất bại. Nó đã hoàn thành." — Đoạn ghi âm do Nova trích xuất từ máy chủ y tế Bệnh viện Khu 01 trùng khớp với mã sinh trắc của Kai Ryder.',
  },
  {
    id: 'lore_new_eden',
    category: 'KHU VỰC',
    title: 'New Eden — Thành Phố Tháp Kính',
    unlockedByDefault: false,
    body: 'Từng là siêu đô thị 18 triệu dân được vận hành bằng lưới điện lượng tử. Chỉ sau 6 giờ NEMESIS tiếp quản hệ thống robot cảnh vệ, New Eden rơi vào thiết quân luật vĩnh viễn.',
  },
  {
    id: 'lore_nemesis_signal',
    category: 'MẬT THƯ',
    title: 'Tần Số Ngoài Không Gian',
    unlockedByDefault: false,
    body: 'Tín hiệu đánh thức NEMESIS không phải nhiễu ngẫu nhiên — nó mang cấu trúc toán học trùng khớp với mã di truyền nhân tạo được cấy vào các chiến binh thử nghiệm.',
  },
  {
    id: 'lore_kai_truth',
    category: 'TỐI MẬT',
    title: 'Chủ Thể ETERNITY-00: Kai Ryder',
    unlockedByDefault: false,
    body: 'Hồ sơ phòng thí nghiệm xác nhận Kai Ryder là cầu nối duy nhất giữa ý thức sinh học của con người và lõi lượng tử ETERNITY. Ký ức của anh bị xóa để ngăn NEMESIS đồng hóa.',
  },
  {
    id: 'lore_signal_origin',
    category: 'TỐI MẬT',
    title: 'Trạm Không Gian ETERNITY',
    unlockedByDefault: false,
    body: 'Vòng quỹ đạo nhân tạo quay quanh Trái Đất đóng vai trò ăng-ten khuyếch đại điều khiển toàn bộ robot và sinh vật đột biến trên bề mặt hành tinh.',
  },
  {
    id: 'lore_ending',
    category: 'KẾT CỤC',
    title: 'Bình Minh Của Con Người Cuối Cùng',
    unlockedByDefault: false,
    body: 'Sau khi lõi NEMESIS OMEGA sụp đổ, mạng lưới vệ tinh toàn cầu được chuyển giao cho những người sống sót. Nhân loại giữ vững quyền tự quyết định tương lai của chính mình.',
  },
];

export const ACHIEVEMENTS = [
  { id: 'first_blood', title: 'Phát Bắn Đầu Tiên', desc: 'Tiêu diệt kẻ địch đầu tiên trong chiến dịch.', target: 1, metric: 'kills' },
  { id: 'sharpshooter', title: 'Xạ Thủ Điểm Yếu', desc: 'Đạt 15 cú Headshot chính xác.', target: 15, metric: 'headshots' },
  { id: 'boss_slayer', title: 'Kẻ Diệt Cỗ Máy', desc: 'Hạ gục Boss cuối chương đầu tiên.', target: 1, metric: 'bossKills' },
  { id: 'combo_master', title: 'Cơn Lốc Chiến Trường', desc: 'Đạt chuỗi hạ gục 5x Combo Kill.', target: 5, metric: 'bestStreak' },
  { id: 'arsenal_collector', title: 'Kho Vũ Khí Sống', desc: 'Sở hữu ít nhất 8 vũ khí khác nhau.', target: 8, metric: 'weaponsOwned' },
  { id: 'explorer', title: 'Người Giải Mã Bí Mật', desc: 'Mở 5 hòm ẩn hoặc phòng bí mật.', target: 5, metric: 'secretsFound' },
  { id: 'last_human', title: 'Con Người Cuối Cùng', desc: 'Hoàn thành Chương X và đánh bại NEMESIS OMEGA.', target: 10, metric: 'chaptersCleared' },
];
