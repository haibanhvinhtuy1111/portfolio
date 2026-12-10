import { useCallback, useEffect, useRef, useState } from 'react';
import { Capabilities } from './components/Capabilities.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ContactSection } from './components/ContactSection.tsx';
import { Footer } from './components/Footer.tsx';
import { Header, type NavItem } from './components/Header.tsx';
import { Hero } from './components/Hero.tsx';
import { JourneySection } from './components/JourneySection.tsx';
import { ProjectModal } from './components/ProjectModal.tsx';
import { ProjectsSection } from './components/ProjectsSection.tsx';
import { SmtWorkbench } from './components/SmtWorkbench.tsx';
import { Toast } from './components/Toast.tsx';
import bomSampleJson from './data/bomSample.json';
import profileJson from './data/profile.json';
import projectsJson from './data/projects.json';
import skillsJson from './data/skills.json';
import { useGitHubProfile } from './hooks/useGitHubProfile.ts';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.ts';
import { useLocale } from './hooks/useLocale.ts';
import { useScrollSpy } from './hooks/useScrollSpy.ts';
import { useTheme } from './hooks/useTheme.ts';
import type {
  BomSampleData,
  ProfileData,
  ProjectItem,
  SkillsData,
} from './types/portfolio.ts';
import { copyToClipboard } from './utils/clipboard.ts';

const profile = profileJson as ProfileData;
const skills = skillsJson as SkillsData;
const projects = projectsJson as ProjectItem[];
const bomSample = bomSampleJson as BomSampleData;

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'about', label: { vi: 'Giới thiệu', en: 'About' } },
  { id: 'skills', label: { vi: 'Kỹ năng', en: 'Skills' } },
  { id: 'projects', label: { vi: 'Dự án', en: 'Projects' } },
  { id: 'smt-lab', label: { vi: 'SMT Lab', en: 'SMT Lab' } },
  { id: 'journey', label: { vi: 'Hành trình', en: 'Journey' } },
  { id: 'contact', label: { vi: 'Liên hệ', en: 'Contact' } },
] as const;

const SECTION_IDS = NAV_ITEMS.map((item) => item.id);

export function App() {
  const { theme, toggleTheme } = useTheme();
  const { locale, toggleLocale } = useLocale();
  const { activeId, progress } = useScrollSpy(SECTION_IDS);
  const githubStats = useGitHubProfile(profile.githubUsername);

  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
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
    }, 2400);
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
    setPaletteOpen((prev) => !prev);
  }, []);

  const handleCloseAll = useCallback(() => {
    setPaletteOpen(false);
    setSelectedProject(null);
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
      setSelectedProject(match);
    }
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
        locale === 'vi'
          ? `Đã sao chép email: ${emailAddress}`
          : `Copied email: ${emailAddress}`,
      );
    }
  }, [emailAddress, locale, showToast]);

  const handleToggleTheme = useCallback(() => {
    toggleTheme();
    showToast(
      theme === 'dark'
        ? locale === 'vi'
          ? 'Đã chuyển sang giao diện Sáng'
          : 'Switched to Light Mode'
        : locale === 'vi'
          ? 'Đã chuyển sang giao diện Tối'
          : 'Switched to Dark Mode',
    );
  }, [locale, showToast, theme, toggleTheme]);

  const handleToggleLocale = useCallback(() => {
    toggleLocale();
    showToast(locale === 'vi' ? 'Switched language to English' : 'Đã chuyển sang Tiếng Việt');
  }, [locale, showToast, toggleLocale]);

  return (
    <div id="top">
      <a href="#main-content" className="skip-link">
        {locale === 'vi' ? 'Bỏ qua đến nội dung chính' : 'Skip to main content'}
      </a>

      <Header
        monogram={profile.monogram}
        domain={profile.domain}
        navItems={NAV_ITEMS}
        activeSection={activeId}
        progress={progress}
        locale={locale}
        theme={theme}
        onToggleLocale={handleToggleLocale}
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
          onSelectProject={setSelectedProject}
        />

        <SmtWorkbench
          bomSample={bomSample}
          locale={locale}
          onNotify={showToast}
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

      <CommandPalette
        open={paletteOpen}
        locale={locale}
        theme={theme}
        projects={projects}
        email={emailAddress}
        githubUrl={`https://github.com/${profile.githubUsername}`}
        onClose={() => setPaletteOpen(false)}
        onNavigateSection={handleNavigateSection}
        onOpenProject={setSelectedProject}
        onToggleTheme={handleToggleTheme}
        onToggleLocale={handleToggleLocale}
        onCopyEmail={handleCopyEmail}
        onPrintCv={handlePrintCv}
      />

      <Toast message={toastMessage} />
    </div>
  );
}

export default App;
