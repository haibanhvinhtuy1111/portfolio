import type {
  EngineeringNote,
  Locale,
  ProfileData,
  ProjectItem,
  SkillsData,
} from '../types/portfolio.ts';

export interface TwinCitation {
  type: 'project' | 'note' | 'section';
  id: string;
  label: string;
}

export interface TwinAnswer {
  text: string;
  citations: TwinCitation[];
  engine: 'gemini' | 'local';
}

export interface TwinContext {
  profile: ProfileData;
  skills: SkillsData;
  projects: ProjectItem[];
  notes: EngineeringNote[];
}

function includesAny(haystack: string, needles: readonly string[]): boolean {
  return needles.some((word) => haystack.includes(word));
}

/**
 * Deterministic, zero-hallucination grounded Q&A fallback over Phạm Ngọc Hải's real portfolio data.
 * Activates automatically in offline mode or when GEMINI_API_KEY is not configured on Vercel.
 */
export function answerLocally(
  question: string,
  locale: Locale,
  ctx: TwinContext,
): TwinAnswer {
  const q = question.trim().toLowerCase();

  // 1. Specific project queries
  for (const project of ctx.projects) {
    const tokens = [
      project.id.toLowerCase(),
      project.code.toLowerCase(),
      project.title.vi.toLowerCase(),
      project.title.en.toLowerCase(),
      project.title.zh.toLowerCase(),
    ];
    const extraMatch =
      (project.id === 'haixemphim' && includesAny(q, ['phim', 'movie', 'hls', 'next.js', 'nextjs', '影视'])) ||
      (project.id === 'chamcong' && includesAny(q, ['chấm công', 'cham cong', 'attendance', 'chart.js', '考勤'])) ||
      (project.id === 'salary-manager' && includesAny(q, ['dobest', 'salary', 'lương', 'payroll', '薪资'])) ||
      (project.id === 'telegram-lectures' && includesAny(q, ['telegram', 'bài giảng', 'lecture', 'drive', '课件'])) ||
      (project.id === 'smt-automation' && includesAny(q, ['autohotkey', 'ahk', 'macro', 'bom', 'python', '自动化', '飞达']));

    if (tokens.some((tok) => tok.length > 3 && q.includes(tok)) || extraMatch) {
      const arch = project.architecture[locale].map((line) => `• ${line}`).join('\n');
      const intro =
        locale === 'vi'
          ? `**${project.title.vi}** (${project.code} · ${project.categoryLabel}):\n${project.solution.vi}\n\n**Điểm nhấn kỹ thuật:**\n${arch}\n\n**Stack:** ${project.stack.join(', ')}.`
          : locale === 'zh'
            ? `**${project.title.zh}**（${project.code} · ${project.categoryLabel}）：\n${project.solution.zh}\n\n**技术架构要点：**\n${arch}\n\n**技术栈：** ${project.stack.join('、')}。`
            : `**${project.title.en}** (${project.code} · ${project.categoryLabel}):\n${project.solution.en}\n\n**Technical highlights:**\n${arch}\n\n**Stack:** ${project.stack.join(', ')}.`;

      return {
        text: intro,
        citations: [{ type: 'project', id: project.id, label: `${project.code} · ${project.title[locale]}` }],
        engine: 'local',
      };
    }
  }

  // 2. SMT Operations & Chinese / FDI experience
  if (includesAny(q, ['smt', 'vật tư', 'nhà máy', 'fdi', 'tiếng trung', 'chinese', '中文', '物料', '产线', 'factory', 'kitting'])) {
    const smtJourney = ctx.profile.journey.find((j) => j.id === 'smt-operations');
    const bullets = smtJourney ? smtJourney.highlights[locale].map((b) => `• ${b}`).join('\n') : '';
    const text =
      locale === 'vi'
        ? `Phạm Ngọc Hải có kinh nghiệm thực chiến về **vận hành & quản lý vật tư SMT** trong môi trường nhà máy điện tử FDI, đồng thời giao tiếp công việc trực tiếp bằng **Tiếng Trung (中文)**:\n\n${bullets}\n\nBạn có thể trải nghiệm trực tiếp mô phỏng **3D PCB + SMT BOM Workbench** ở mục 03.`
        : locale === 'zh'
          ? `范玉海拥有外资电子厂 **SMT 物料管控与产线运营** 实战经验，并可直接用 **中文** 与工程及产线主管高效协作：\n\n${bullets}\n\n欢迎点击下方进入 **03 / SMT 数字孪生实验室** 体验 3D PCB 与实时 BOM 核对。`
          : `Phạm Ngọc Hải combines hands-on **SMT Material Control & Line Operations** in FDI electronics factories with working-level **Chinese (中文)** communication:\n\n${bullets}\n\nExplore the interactive **3D PCB + SMT BOM Workbench** in Section 03.`;

    return {
      text,
      citations: [
        { type: 'section', id: 'smt-lab', label: '03 / SMT Digital Twin & Lab' },
        { type: 'note', id: 'smt-bom-reconciliation-python', label: 'NOTE-01 · Python BOM' },
      ],
      engine: 'local',
    };
  }

  // 3. Skills / Tech Stack
  if (includesAny(q, ['skill', 'kỹ năng', 'stack', 'tech', 'công nghệ', 'ngôn ngữ', '技能', '技术栈', 'rust', 'wasm', 'react', 'typescript'])) {
    const devTags = ctx.skills.pillars[0]?.tags.map((t) => t.label).join(', ') ?? '';
    const smtTags = ctx.skills.pillars[1]?.tags.map((t) => t.label).join(', ') ?? '';
    const text =
      locale === 'vi'
        ? `Năng lực kỹ thuật của Hải gồm 3 trụ cột chính:\n• **Phần mềm & Tự động hóa:** ${devTags}, Rust/WebAssembly, WebGL/Three.js.\n• **Vận hành SMT:** ${smtTags}.\n• **Ngoại ngữ:** Tiếng Việt (Bản ngữ), Tiếng Trung (Công việc FDI), Tiếng Anh (Đọc tài liệu kỹ thuật).`
        : locale === 'zh'
          ? `范玉海的核心技术能力涵盖三大维度：\n• **软件开发与自动化：** ${devTags}、Rust/WebAssembly、Three.js/WebGL。\n• **SMT 产线与物料：** ${smtTags}。\n• **工作语言：** 越南语（母语）、中文（外企工作沟通）、英语（技术文档阅读）。`
          : `Hải's capabilities span three complementary pillars:\n• **Software & Automation:** ${devTags}, Rust/WebAssembly, and Three.js/WebGL.\n• **SMT Operations:** ${smtTags}.\n• **Languages:** Vietnamese (Native), Chinese (Factory/Work), English (Technical Docs).`;

    return {
      text,
      citations: [{ type: 'section', id: 'skills', label: '01 / Capabilities' }],
      engine: 'local',
    };
  }

  // 4. Contact / Hiring / CV
  if (includesAny(q, ['liên hệ', 'contact', 'hire', 'tuyển', 'cv', 'resume', 'email', '联系', '简历', '面试'])) {
    const text =
      locale === 'vi'
        ? `${ctx.profile.availability.vi}.\n\nBạn có thể gửi tin nhắn trực tiếp qua form **Serverless → Telegram** ở mục Liên hệ, hoặc mở **CV Studio** để xuất bản CV A4 tùy chỉnh theo vai trò (Software Engineering / SMT Operations / 3 ngôn ngữ).`
        : locale === 'zh'
          ? `${ctx.profile.availability.zh}。\n\n您可以在页面底部通过 **Serverless → Telegram** 表单直接留言，或打开 **CV 简历工坊** 导出定制版 A4 中/英/越简历。`
          : `${ctx.profile.availability.en}.\n\nSend a message directly through the **Serverless → Telegram** contact form, or launch **CV Studio** to export a role-tailored A4 PDF resume.`;

    return {
      text,
      citations: [{ type: 'section', id: 'contact', label: '06 / Contact' }],
      engine: 'local',
    };
  }

  // 5. Default 30-second executive pitch
  const text =
    locale === 'vi'
      ? `**Tóm tắt nhanh về ${ctx.profile.name}:**\n${ctx.profile.bio.vi}\n\n• **Sản phẩm đã triển khai:** 4 Web App trên Vercel (Chấm Công PWA, Dobest Salary Pro, Telegram Lectures, Next.js Movie App) + Bộ tự động hóa SMT (Python & AutoHotkey).\n• **Điểm khác biệt:** Hiểu sâu thực tế sản xuất SMT, giao tiếp tiếng Trung FDI và trực tiếp viết phần mềm giải quyết bài toán vận hành.`
      : locale === 'zh'
        ? `**${ctx.profile.name} 30 秒核心简介：**\n${ctx.profile.bio.zh}\n\n• **已交付作品：** 4 款部署于 Vercel 的实用 Web 应用 + Python/AutoHotkey SMT 自动化工具集。\n• **核心差异化优势：** 兼具软件工程落地能力、外资 SMT 工厂物料实战与中文跨团队沟通能力。`
        : `**30-second brief on ${ctx.profile.name}:**\n${ctx.profile.bio.en}\n\n• **Shipped work:** 4 live Vercel web apps (Attendance PWA, Dobest Salary Pro, Lecture Drive, Next.js Streaming) + Python/AutoHotkey SMT automation tools.\n• **Differentiator:** Direct shop-floor SMT operations fluency + working Chinese (中文) + end-to-end software execution.`;

  return {
    text,
    citations: [
      { type: 'project', id: 'haixemphim', label: 'PRJ-04 · Next.js App' },
      { type: 'section', id: 'smt-lab', label: '03 / SMT Digital Twin' },
    ],
    engine: 'local',
  };
}
