'use client';

import {
  Film,
  Folder,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Music,
  Plus,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type {
  StorageUsageSummary,
  StudioView,
  VideoProject,
} from '../types/cutter.types';
import { formatFileSize } from '../utils/timecode';

export interface AppSidebarProps {
  activeView: StudioView;
  activeProject: VideoProject | null;
  projectCount: number;
  folderCount: number;
  musicCount: number;
  storageSummary: StorageUsageSummary;
  mobileOpen: boolean;
  onToggleMobile: () => void;
  onSelectView: (view: StudioView) => void;
  onNewProject: () => void;
}

export function AppSidebar({
  activeView,
  activeProject,
  projectCount,
  folderCount,
  musicCount,
  storageSummary,
  mobileOpen,
  onToggleMobile,
  onSelectView,
  onNewProject,
}: AppSidebarProps) {
  const navItems: {
    id: StudioView;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    {
      id: 'projects',
      label: 'Projects',
      count: projectCount,
      icon: FolderKanban,
    },
    { id: 'folders', label: 'Cut Folders', count: folderCount, icon: Folder },
    {
      id: 'music-library',
      label: 'Background Audio',
      count: musicCount,
      icon: Music,
    },
  ];

  const handleNavigate = (view: StudioView) => {
    onSelectView(view);
    if (mobileOpen) onToggleMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0E1117] px-4 py-5">
      <div>
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-[#F3F5F8] cursor-pointer"
          >
            CutReel
          </button>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onToggleMobile}
            className="rounded-lg p-1.5 text-[#8E96A8] hover:bg-white/5 hover:text-[#F3F5F8] lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5">
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => {
              onNewProject();
              if (mobileOpen) onToggleMobile();
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Project
          </Button>
        </div>

        <nav
          aria-label="Core studio navigation"
          className="mt-6 space-y-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#181D27] text-[#F3F5F8]'
                    : 'text-[#9AA2B5] hover:bg-white/[0.04] hover:text-[#F3F5F8]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${isActive ? 'text-amber-400' : 'text-[#6F788C]'}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="font-mono text-xs tabular-nums text-[#7E879A]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {activeProject && (
          <div className="mt-6 border-t border-white/8 pt-5">
            <p className="px-3 text-xs font-medium text-[#7E879A]">
              Active Session
            </p>
            <button
              type="button"
              onClick={() => handleNavigate('editor')}
              className="mt-2 flex w-full items-center gap-2.5 rounded-lg border border-white/8 bg-[#12151C] px-3 py-2.5 text-left transition-colors hover:border-amber-500/40 cursor-pointer"
            >
              <Film
                className="h-4 w-4 shrink-0 text-amber-400"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-[#F3F5F8]">
                  {activeProject.name}
                </span>
                <span className="block font-mono text-[11px] tabular-nums text-[#7E879A]">
                  {activeProject.segments.length} segments
                </span>
              </span>
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-white/8 px-2 pt-4 text-xs text-[#7E879A]">
        <p className="font-medium text-[#A8B0C2]">Local IndexedDB</p>
        <p className="mt-1 font-mono tabular-nums">
          {formatFileSize(storageSummary.totalBytes)} ·{' '}
          {storageSummary.clipCount} clips
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar when outside editor */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/8 bg-[#0E1117]/95 px-4 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={onToggleMobile}
            className="rounded-lg p-2 text-[#A8B0C2] hover:bg-white/5 hover:text-[#F3F5F8] cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="font-display text-base font-bold text-[#F3F5F8]">
            CutReel
          </span>
        </div>
        <Button variant="primary" size="sm" onClick={onNewProject}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New Project
        </Button>
      </div>

      {/* Desktop fixed left sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-white/8 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 border-r border-white/10 shadow-2xl">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={onToggleMobile}
            className="flex-1 bg-black/70"
          />
        </div>
      )}
    </>
  );
}
