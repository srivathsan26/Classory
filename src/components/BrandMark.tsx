import React, { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import type { TenantBranding, UserRole } from '../shared/types';

interface ClassoryLogoProps {
  dark?: boolean;
  compact?: boolean;
  showTagline?: boolean;
}

export const ClassoryLogo: React.FC<ClassoryLogoProps> = ({
  dark = false,
  compact = false,
  showTagline = false,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <div className="inline-flex items-center gap-2.5 min-w-0">
      {!logoFailed ? (
        <img
          src="/classory-logo.png"
          alt="classory"
          referrerPolicy="no-referrer"
          onError={() => setLogoFailed(true)}
          className={`${compact ? 'h-7' : 'h-8'} w-auto object-contain shrink-0`}
        />
      ) : (
        <>
          <svg
            viewBox="0 0 40 40"
            className={`${compact ? 'h-7 w-7' : 'h-8 w-8'} shrink-0`}
            aria-hidden="true"
          >
            <rect
              width="40"
              height="40"
              rx="10"
              fill={dark ? 'rgba(255,255,255,0.12)' : '#1A6560'}
            />
            {/* Graduation cap sitting atop the letter c */}
            <path d="M20 7L9 12.2L20 17.4L31 12.2L20 7Z" fill="#F4A582" />
            <path d="M29.5 13V17.5" stroke="#F4A582" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="29.5" cy="18.3" r="1.4" fill="#2BA89A" />
            <path
              d="M25.2 21.8C24.2 20.1 22.3 19.1 20 19.1C16.2 19.1 13.5 21.8 13.5 25.5C13.5 29.2 16.2 31.9 20 31.9C22.4 31.9 24.3 30.8 25.3 29.1"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </svg>
          <div className="min-w-0">
            <div
              className={`${compact ? 'text-base' : 'text-xl'} font-bold tracking-tight leading-none whitespace-nowrap ${
                dark ? 'text-white' : 'text-[var(--ink)]'
              }`}
            >
              classory
            </div>
            {showTagline && (
              <div
                className={`mt-0.5 text-[10px] font-medium truncate ${
                  dark ? 'text-white/65' : 'text-[var(--grey-text)]'
                }`}
              >
                One Classroom, Millions of Stories
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

interface BrandMarkProps {
  tenant?: TenantBranding | null;
  role?: UserRole;
  dark?: boolean;
  compact?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ tenant, role, dark = false, compact = false }) => {
  const isWhiteLabeledForUser =
    Boolean(tenant?.hideClassoryBranding) && (role === 'student' || role === 'parent');

  const displayName = tenant ? tenant.shortName : 'classory';

  if (!tenant) {
    return <ClassoryLogo dark={dark} compact={compact} showTagline={!compact} />;
  }

  if (isWhiteLabeledForUser) {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        {tenant.logoUrl ? (
          <img
            src={tenant.logoUrl}
            alt={tenant.name}
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-lg object-cover shrink-0 border border-[var(--grey-border)]"
          />
        ) : (
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white shrink-0"
            style={{ backgroundColor: 'var(--teal-900)' }}
          >
            {tenant.shortName.slice(0, 2).toUpperCase()}
          </span>
        )}
        <span
          className={`text-lg font-bold tracking-tight truncate ${
            dark ? 'text-white' : 'text-[var(--ink)]'
          }`}
        >
          {displayName}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {tenant.logoUrl ? (
        <img
          src={tenant.logoUrl}
          alt={tenant.name}
          referrerPolicy="no-referrer"
          className="h-8 w-8 rounded-lg object-cover shrink-0"
        />
      ) : (
        <span
          className="flex h-8 w-8 items-center justify-center rounded-xl shrink-0"
          style={{
            backgroundColor: dark ? 'rgba(255,255,255,0.1)' : 'var(--teal-50)',
            color: dark ? 'var(--coral)' : 'var(--teal-900)',
          }}
        >
          <GraduationCap className="h-4.5 w-4.5" />
        </span>
      )}
      <div className="min-w-0">
        <div
          className={`text-lg font-bold tracking-tight leading-none whitespace-nowrap ${
            dark ? 'text-white' : 'text-[var(--ink)]'
          }`}
        >
          {tenant.shortName}
        </div>
        {!compact && (
          <div className={`mt-0.5 text-[10px] font-medium truncate ${dark ? 'text-white/60' : 'text-[var(--grey-text)]'}`}>
            {tenant.subdomain}
          </div>
        )}
      </div>
    </div>
  );
};

