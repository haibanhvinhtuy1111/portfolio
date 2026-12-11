import { useEffect, useRef, useState, type FormEvent } from 'react';
import { pick } from '../data/uiCopy.ts';
import type {
  BomSampleData,
  Locale,
  ProfileData,
  ProjectItem,
  Theme,
} from '../types/portfolio.ts';
import { soundEngine } from '../utils/soundEngine.ts';
import {
  executeTerminalCommand,
  TERMINAL_COMMANDS,
  type TerminalSideEffect,
} from '../utils/terminalEngine.ts';
import { CloseIcon } from './Icons.tsx';

interface TerminalModalProps {
  open: boolean;
  locale: Locale;
  theme: Theme;
  sfxEnabled: boolean;
  profile: ProfileData;
  projects: ProjectItem[];
  bomSample: BomSampleData;
  onClose: () => void;
  onEffect: (effect: TerminalSideEffect) => void;
}

interface HistoryEntry {
  id: number;
  command?: string;
  lines: string[];
}

const QUICK_CHIPS = ['help', 'whoami', 'ls', 'smt --qty 1500', 'cat profile.json', 'lang zh'] as const;

export function TerminalModal({
  open,
  locale,
  theme,
  sfxEnabled,
  profile,
  projects,
  bomSample,
  onClose,
  onEffect,
}: TerminalModalProps) {
  const [entries, setEntries] = useState<HistoryEntry[]>([
    {
      id: 1,
      lines: [
        'PHAMNGOCHAI.CV INTERACTIVE WORKSTATION SHELL v4.0',
        'Type `help` for commands, `smt --qty 1500` for live BOM check, or click a shortcut below.',
      ],
    },
  ]);
  const [input, setInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyCursor, setHistoryCursor] = useState<number>(-1);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [entries]);

  if (!open) return null;

  const runCommand = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    soundEngine.play('click');

    const result = executeTerminalCommand(trimmed, {
      locale,
      theme,
      sfxEnabled,
      profile,
      projects,
      bomSample,
    });

    setCmdHistory((prev) => [trimmed, ...prev.slice(0, 29)]);
    setHistoryCursor(-1);
    setInput('');

    if (result.effect?.type === 'clear') {
      setEntries([]);
      return;
    }

    setEntries((prev) => [
      ...prev,
      { id: Date.now() + prev.length, command: trimmed, lines: result.lines },
    ]);

    if (result.effect) {
      onEffect(result.effect);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    runCommand(input);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (cmdHistory.length === 0) return;
      const nextIdx = Math.min(historyCursor + 1, cmdHistory.length - 1);
      setHistoryCursor(nextIdx);
      setInput(cmdHistory[nextIdx]);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (historyCursor <= 0) {
        setHistoryCursor(-1);
        setInput('');
      } else {
        const nextIdx = historyCursor - 1;
        setHistoryCursor(nextIdx);
        setInput(cmdHistory[nextIdx]);
      }
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const lower = input.trim().toLowerCase();
      if (!lower) return;
      const match = TERMINAL_COMMANDS.find((cmd) => cmd.startsWith(lower));
      if (match) setInput(match);
    }
  };

  return (
    <div
      className="palette-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick(locale, 'Workstation Terminal', 'Interactive Engineering Terminal', '交互式工程终端')}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="terminal-dialog">
        <div className="terminal-header">
          <div className="terminal-title-group">
            <span className="terminal-badge">~/$ SHELL</span>
            <span className="terminal-host">phamngochai@smt-workstation</span>
          </div>
          <button
            type="button"
            className="code-copy-btn"
            onClick={onClose}
            aria-label="Close terminal"
          >
            <CloseIcon width={14} height={14} />
            <span>ESC</span>
          </button>
        </div>

        <div className="terminal-quick-bar">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              className="terminal-chip"
              onClick={() => runCommand(chip)}
            >
              {chip}
            </button>
          ))}
        </div>

        <div ref={bodyRef} className="terminal-output" onClick={() => inputRef.current?.focus()}>
          {entries.map((entry) => (
            <div key={entry.id} className="terminal-block">
              {entry.command && (
                <div className="terminal-cmd-line">
                  <span className="terminal-prompt">hai@cv:~$</span>
                  <span>{entry.command}</span>
                </div>
              )}
              {entry.lines.map((line, i) => (
                <pre key={i} className="terminal-out-line">
                  {line}
                </pre>
              ))}
            </div>
          ))}
        </div>

        <form className="terminal-input-row" onSubmit={handleSubmit}>
          <span className="terminal-prompt">hai@cv:~$</span>
          <input
            ref={inputRef}
            id="terminal-input"
            type="text"
            className="terminal-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            spellCheck={false}
            placeholder="help | smt --qty 1500 | open haixemphim | lang zh"
          />
          <button type="submit" className="code-copy-btn">
            RUN ↵
          </button>
        </form>
      </div>
    </div>
  );
}
