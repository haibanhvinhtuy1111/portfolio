import { useCallback, useEffect, useRef, useState } from 'react';
import { Capabilities } from './components/Capabilities.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ContactSection } from './components/ContactSection.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { Hero } from './components/Hero.tsx';
import { JourneySection } from './components/JourneySection.tsx';
import { NoteModal } from './components/NoteModal.tsx';
import { NotesSection } from './components/NotesSection.tsx';
import { ProjectModal } from './components/ProjectModal.tsx';
import { ProjectsSection } from './components/ProjectsSection.tsx';
import { SmtWorkbench } from './components/SmtWorkbench.tsx';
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

const profile = profileJson as ProfileData;
const skills = skillsJson as SkillsData;
const projects = projectsJson as ProjectItem[];
const bomSample = bomSampleJson as BomSampleData;
const SECTION_IDS = NAV_COPY.map((item) => item.id);

export function App() {
  const { theme, toggleTheme } = useTheme();
  const { locale, setLocale } = useLocale();
  const { activeId, progress } = useScrollSpy(SECTION_IDS);
  const githubStats = useGitHubProfile(profile.githubUsername);
  useScrollReveal();

  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [selectedNote, setSelectedNote] = useState<EngineeringNote | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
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

  const handleOpenPalette = useCallback(() => {
    setSelectedProject(null);
    setSelectedNote(null);
    setPaletteOpen((prev) => !prev);
  }, []);

  const handleCloseAll = useCallback(() => {
    setPaletteOpen(false);
    setSelectedProject(null);
    setSelectedNote(null);
  }, []);

  useKeyboardShortcuts({
    onOpenPalette: handleOpenPalette,
    onCloseAll: handleCloseAll,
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
      setSelectedNote(null);
      setSelectedProject(match);
    }
  }, []);

  const handleOpenProject = useCallback((project: ProjectItem) => {
    setSelectedNote(null);
    setSelectedProject(project);
  }, []);

  const handleOpenNote = useCallback((note: EngineeringNote) => {
    setSelectedProject(null);
    setSelectedNote(note);
  }, []);

  const handlePrintCv = useCallback(() => {
    window.print();
  }, []);

  const emailContact = profile.contacts.find((c) => c.id === 'email');
  const emailAddress = emailContact?.value ?? 'phamngochai@example.com';

  const handleCopyEmail = useCallback(async () => {
    const ok = await copyToClipboard(emailAddress);
    if (ok) {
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
        onSelectLocale={handleSelectLocale}
        onToggleTheme={handleToggleTheme}
        onOpenPalette={() => setPaletteOpen(true)}
      />

      <main id="main-content">
        <Hero
          profile={profile}
          locale={locale}
          theme={theme}
          onPrintCv={handlePrintCv}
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
          onPrintCv={handlePrintCv}
          onNotify={showToast}
        />
      </main>

      <Footer
        name={profile.name}
        domain={profile.domain}
        locale={locale}
        onOpenPalette={() => setPaletteOpen(true)}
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

      <CommandPalette
        open={paletteOpen}
        locale={locale}
        theme={theme}
        projects={projects}
        notes={ENGINEERING_NOTES}
        email={emailAddress}
        githubUrl={`https://github.com/${profile.githubUsername}`}
        onClose={() => setPaletteOpen(false)}
        onNavigateSection={handleNavigateSection}
        onOpenProject={handleOpenProject}
        onOpenNote={handleOpenNote}
        onToggleTheme={() => handleToggleTheme()}
        onSelectLocale={handleSelectLocale}
        onCopyEmail={handleCopyEmail}
        onPrintCv={handlePrintCv}
      />

      <Toast message={toastMessage} />
    </div>
  );
}

export default App;
