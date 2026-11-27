import { FileText } from 'lucide-react';
import type { User } from '../types';

interface HeaderProps {
  users: User[];
  currentUser: User | null;
  onSwitchUser: (user: User) => void;
  switching?: boolean;
}

export function Header({ users, currentUser, onSwitchUser, switching = false }: HeaderProps) {
  return (
    <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
          <FileText className="h-4 w-4" />
        </div>
        <div>
          <h1 className="text-base font-semibold tracking-tight text-slate-900 leading-none">
            Ajaia Docs
          </h1>
          <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
            Collaborative Document Workspace
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <span className="text-xs font-medium text-slate-500 hidden md:inline">
          Demo Account
        </span>
        <div
          role="group"
          aria-label="Switch demo account"
          className="inline-flex items-center rounded-lg bg-slate-100 p-1 border border-slate-200/80"
        >
          {users.map((user) => {
            const isActive = currentUser?.id === user.id;
            return (
              <button
                key={user.id}
                type="button"
                disabled={switching}
                onClick={() => onSwitchUser(user)}
                title={`${user.name} (${user.email})`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer disabled:opacity-60 ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: user.avatarColor }}
                />
                <span>{user.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
