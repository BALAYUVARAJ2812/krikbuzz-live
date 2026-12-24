import type { ReactNode } from 'react';
import { Footer } from './Footer';
import { Header } from './Header';
import { NavTabs, type NavSectionId } from './NavTabs';

interface LayoutProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  children: ReactNode;
}

export function Layout({ activeSection, onSelectSection, children }: LayoutProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header activeSection={activeSection} onSelectSection={onSelectSection} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      <Footer />
      <NavTabs activeSection={activeSection} onSelect={onSelectSection} variant="mobile" />
    </div>
  );
}
