import { useCallback, useEffect, useRef, useState } from 'react';
import { AiTwinDrawer } from './components/AiTwinDrawer.tsx';
import { Capabilities } from './components/Capabilities.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ContactSection } from './components/ContactSection.tsx';
import { CvStudioModal } from './components/CvStudioModal.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { Hero } from './components/Hero.tsx';
import { JourneySection } from './components/JourneySection.tsx';
import { NoteModal } from './components/NoteModal.tsx';
import { NotesSection } from './components/NotesSection.tsx';
import { ProjectModal } from './components/ProjectModal.tsx';
import { ProjectsSection } from './components/ProjectsSection.tsx';
import { SmtWorkbench } from './components/SmtWorkbench.tsx';
import { TerminalModal } from './components/TerminalModal.tsx';
import { Toast } from './components/Toast.tsx';
import bomSampleJson from './data/bomSample.json';
import { ENGINEERING_NOTES } from './data/notes.ts';
import profileJson from './data/profile.json';
import projectsJson from './data/projects.json';
import skillsJson from './data/skills.json';
import { LOCALE_NAMES, NAV_COPY, pick } from './data/uiCopy.ts';
import { useGitHubProfile } from './hooks/useGitHubProfile.ts';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.ts';
import { useLocale } from './hooks/useLocale.ts';
import { useScrollReveal } from './hooks/useReveal.ts';
import { useScrollSpy } from './hooks/useScrollSpy.ts';
import { useSpatialCards } from './hooks/useSpatialCards.ts';
import { useTheme, type ThemeToggleOrigin } from './hooks/useTheme.ts';
import type {
  BomSampleData,
  EngineeringNote,
  Locale,
  ProfileData,
  ProjectItem,
  SkillsData,
} from './types/portfolio.ts';
import { copyToClipboard } from './utils/clipboard.ts';
import type { TwinCitation } from './utils/localTwinEngine.ts';
import { soundEngine } from './utils/soundEngine.ts';
import type { TerminalSideEffect } from './utils/terminalEngine.ts';

const profile = profileJson as ProfileData;
const skills = skillsJson as SkillsData;
const projects = projectsJson as ProjectItem[];
const bomSample = bomSampleJson as BomSampleData;
const SECTION_IDS = NAV_COPY.map((item) => item.id);

export function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const { locale, setLocale } = useLocale();
  const { activeId, progress } = useScrollSpy(SECTION_IDS);
  const githubStats = useGitHubProfile(profile.githubUsername);
  useScrollReveal();
  useSpatialCards();

  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [selectedNote, setSelectedNote] = useState<EngineeringNote | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [cvStudioOpen, setCvStudioOpen] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => soundEngine.isEnabled());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const closeAllOverlays = useCallback(() => {
    setPaletteOpen(false);
    setSelectedProject(null);
    setSelectedNote(null);
    setAiOpen(false);
    setTerminalOpen(false);
    setCvStudioOpen(false);
  }, []);

  const handleOpenPalette = useCallback(() => {
    setSelectedProject(null);
    setSelectedNote(null);
    setAiOpen(false);
    setTerminalOpen(false);
    setCvStudioOpen(false);
    setPaletteOpen((prev) => !prev);
  }, []);

  const handleToggleTerminal = useCallback(() => {
    setSelectedProject(null);
    setSelectedNote(null);
    setPaletteOpen(false);
    setAiOpen(false);
    setCvStudioOpen(false);
    setTerminalOpen((prev) => !prev);
  }, []);

  useKeyboardShortcuts({
    onOpenPalette: handleOpenPalette,
    onToggleTerminal: handleToggleTerminal,
    onCloseAll: closeAllOverlays,
  });

  const handleNavigateSection = useCallback((sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleInspectProjectById = useCallback((projectId: string) => {
    const match = projects.find((item) => item.id === projectId);
    if (match) {
      closeAllOverlays();
      setSelectedProject(match);
    }
  }, [closeAllOverlays]);

  const handleOpenProject = useCallback((project: ProjectItem) => {
    closeAllOverlays();
    setSelectedProject(project);
  }, [closeAllOverlays]);

  const handleOpenNote = useCallback((note: EngineeringNote) => {
    closeAllOverlays();
    setSelectedNote(note);
  }, [closeAllOverlays]);

  const handleOpenAiTwin = useCallback(() => {
    closeAllOverlays();
    setAiOpen(true);
  }, [closeAllOverlays]);

  const handleOpenCvStudio = useCallback(() => {
    closeAllOverlays();
    setCvStudioOpen(true);
  }, [closeAllOverlays]);

  const handlePrintCv = useCallback(() => {
    window.print();
  }, []);

  const emailContact = profile.contacts.find((c) => c.id === 'email');
  const emailAddress = emailContact?.value ?? 'phamngochai@example.com';

  const handleCopyEmail = useCallback(async () => {
    const ok = await copyToClipboard(emailAddress);
    if (ok) {
      soundEngine.play('confirm');
      showToast(
        pick(
          locale,
          `Đã sao chép email: ${emailAddress}`,
          `Copied email: ${emailAddress}`,
          `已复制邮箱：${emailAddress}`,
        ),
      );
    }
  }, [emailAddress, locale, showToast]);

  const handleToggleTheme = useCallback(
    (origin?: ThemeToggleOrigin) => {
      toggleTheme(origin);
      showToast(
        theme === 'dark'
          ? pick(locale, 'Đã chuyển sang giao diện Sáng', 'Switched to Light Mode', '已切换至浅色模式')
          : pick(locale, 'Đã chuyển sang giao diện Tối', 'Switched to Dark Mode', '已切换至深色模式'),
      );
    },
    [locale, showToast, theme, toggleTheme],
  );

  const handleSelectLocale = useCallback(
    (next: Locale) => {
      if (next === locale) return;
      setLocale(next);
      showToast(
        pick(
          next,
          `Đã chuyển ngôn ngữ sang ${LOCALE_NAMES[next]}`,
          `Language switched to ${LOCALE_NAMES[next]}`,
          `界面语言已切换为 ${LOCALE_NAMES[next]}`,
        ),
      );
    },
    [locale, setLocale, showToast],
  );

  const handleToggleSfx = useCallback(() => {
    const next = !sfxEnabled;
    soundEngine.setEnabled(next);
    setSfxEnabled(next);
    showToast(
      next
        ? pick(locale, 'Đã bật âm thanh cơ học SFX', 'Hardware micro-SFX enabled', '已开启机械微音效 SFX')
        : pick(locale, 'Đã tắt âm thanh SFX', 'Hardware micro-SFX muted', '已关闭微音效 SFX'),
    );
  }, [locale, sfxEnabled, showToast]);

  const handleNavigateCitation = useCallback(
    (citation: TwinCitation) => {
      if (citation.type === 'project') {
        handleInspectProjectById(citation.id);
      } else if (citation.type === 'note') {
        const note = ENGINEERING_NOTES.find((n) => n.slug === citation.id);
        if (note) handleOpenNote(note);
      } else {
        handleNavigateSection(citation.id);
      }
    },
    [handleInspectProjectById, handleNavigateSection, handleOpenNote],
  );

  const handleTerminalEffect = useCallback(
    (effect: TerminalSideEffect) => {
      switch (effect.type) {
        case 'set-locale':
          if (effect.value === 'vi' || effect.value === 'en' || effect.value === 'zh') {
            handleSelectLocale(effect.value);
          }
          break;
        case 'set-theme':
          if (effect.value === 'light' || effect.value === 'dark') {
            setTheme(effect.value);
          }
          break;
        case 'set-sfx': {
          const on = effect.value === 'on';
          soundEngine.setEnabled(on);
          setSfxEnabled(on);
          break;
        }
        case 'open-project':
          if (effect.value) handleInspectProjectById(effect.value);
          break;
        case 'open-cv':
          handleOpenCvStudio();
          break;
        case 'open-ai':
          handleOpenAiTwin();
          break;
        case 'jump':
          if (effect.value) {
            setTerminalOpen(false);
            handleNavigateSection(effect.value);
          }
          break;
        default:
          break;
      }
    },
    [
      handleInspectProjectById,
      handleNavigateSection,
      handleOpenAiTwin,
      handleOpenCvStudio,
      handleSelectLocale,
      setTheme,
    ],
  );

  return (
    <div id="top">
      <a href="#main-content" className="skip-link">
        {pick(locale, 'Bỏ qua đến nội dung chính', 'Skip to main content', '跳至主要内容')}
      </a>

      <Header
        monogram={profile.monogram}
        domain={profile.domain}
        navItems={NAV_COPY}
        activeSection={activeId}
        progress={progress}
        locale={locale}
        theme={theme}
        sfxEnabled={sfxEnabled}
        onSelectLocale={handleSelectLocale}
        onToggleTheme={handleToggleTheme}
        onToggleSfx={handleToggleSfx}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenAiTwin={handleOpenAiTwin}
        onOpenTerminal={handleToggleTerminal}
      />

      <main id="main-content">
        <Hero
          profile={profile}
          locale={locale}
          theme={theme}
          onPrintCv={handleOpenCvStudio}
        />

        <Capabilities
          skills={skills}
          locale={locale}
          onInspectProject={handleInspectProjectById}
        />

        <ProjectsSection
          projects={projects}
          githubStats={githubStats}
          locale={locale}
          onSelectProject={handleOpenProject}
        />

        <SmtWorkbench
          bomSample={bomSample}
          locale={locale}
          theme={theme}
          onNotify={showToast}
        />

        <NotesSection
          notes={ENGINEERING_NOTES}
          locale={locale}
          onSelectNote={handleOpenNote}
        />

        <JourneySection entries={profile.journey} locale={locale} />

        <ContactSection
          contacts={profile.contacts}
          locale={locale}
          onPrintCv={handleOpenCvStudio}
          onNotify={showToast}
        />
      </main>

      <Footer
        name={profile.name}
        domain={profile.domain}
        locale={locale}
        onOpenPalette={() => setPaletteOpen(true)}
        onOpenTerminal={handleToggleTerminal}
        onOpenAiTwin={handleOpenAiTwin}
        onOpenCvStudio={handleOpenCvStudio}
      />

      <ProjectModal
        project={selectedProject}
        projects={projects}
        locale={locale}
        onClose={() => setSelectedProject(null)}
        onSelectProject={setSelectedProject}
      />

      <NoteModal
        note={selectedNote}
        notes={ENGINEERING_NOTES}
        locale={locale}
        onClose={() => setSelectedNote(null)}
        onSelectNote={setSelectedNote}
      />

      <AiTwinDrawer
        open={aiOpen}
        locale={locale}
        profile={profile}
        skills={skills}
        projects={projects}
        notes={ENGINEERING_NOTES}
        onClose={() => setAiOpen(false)}
        onNavigateCitation={handleNavigateCitation}
      />

      <TerminalModal
        open={terminalOpen}
        locale={locale}
        theme={theme}
        sfxEnabled={sfxEnabled}
        profile={profile}
        projects={projects}
        bomSample={bomSample}
        onClose={() => setTerminalOpen(false)}
        onEffect={handleTerminalEffect}
      />

      <CvStudioModal
        open={cvStudioOpen}
        locale={locale}
        profile={profile}
        skills={skills}
        projects={projects}
        onClose={() => setCvStudioOpen(false)}
        onSelectLocale={handleSelectLocale}
        onPrintCv={handlePrintCv}
        onNotify={showToast}
      />

      <CommandPalette
        open={paletteOpen}
        locale={locale}
        theme={theme}
        sfxEnabled={sfxEnabled}
        projects={projects}
        notes={ENGINEERING_NOTES}
        email={emailAddress}
        githubUrl={`https://github.com/${profile.githubUsername}`}
        onClose={() => setPaletteOpen(false)}
        onNavigateSection={handleNavigateSection}
        onOpenProject={handleOpenProject}
        onOpenNote={handleOpenNote}
        onOpenAiTwin={handleOpenAiTwin}
        onOpenTerminal={handleToggleTerminal}
        onOpenCvStudio={handleOpenCvStudio}
        onToggleTheme={() => handleToggleTheme()}
        onToggleSfx={handleToggleSfx}
        onSelectLocale={handleSelectLocale}
        onCopyEmail={handleCopyEmail}
      />

      <Toast message={toastMessage} />
    </div>
  );
}

export default App;
