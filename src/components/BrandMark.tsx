import React from 'react';
import { Building2, GraduationCap } from 'lucide-react';
import type { TenantBranding, UserRole } from '../shared/types';

interface ClassoryLogoProps {
  dark?: boolean;
  compact?: boolean;
  showTagline?: boolean;
  className?: string;
}

/**
 * Authentic Classory brand mark replicating the original logo from classory.app screenshots:
 * Bold friendly typeface with graduation cap over 'C' and the signature tagline
 * "One Classroom, Millions of Stories".
 */
export const ClassoryLogo: React.FC<ClassoryLogoProps> = ({
  dark = false,
  compact = false,
  showTagline = true,
  className = '',
}) => {
  return (
    <div className={`inline-flex items-center gap-2.5 min-w-0 select-none ${className}`}>
      <div className="relative shrink-0 flex items-center justify-center">
        {/* Cap icon precisely positioned above 'C' */}
        <svg
          viewBox="0 0 32 32"
          className={compact ? 'h-7 w-7' : 'h-8 w-8'}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Mortarboard */}
          <path
            d="M16 4L3 10.5L16 17L29 10.5L16 4Z"
            fill={dark ? '#34D399' : '#1A6560'}
          />
          <path
            d="M8.5 13.5V19.5C8.5 22.8 11.8 25.5 16 25.5C20.2 25.5 23.5 22.8 23.5 19.5V13.5"
            stroke={dark ? '#34D399' : '#1A6560'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {/* Hanging tassel */}
          <path
            d="M26.5 12V19.5"
            stroke={dark ? '#F4A582' : '#E07A5F'}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="26.5" cy="20.5" r="1.5" fill={dark ? '#F4A582' : '#E07A5F'} />
        </svg>
      </div>

      <div className="min-w-0">
        <div className="flex items-baseline">
          <span
            className={`font-extrabold tracking-tight leading-none ${
              compact ? 'text-lg' : 'text-xl'
            } ${dark ? 'text-white' : 'text-[#18211E]'}`}
            style={{ fontFamily: "'Outfit', system-ui, -apple-system, sans-serif" }}
          >
            <span className="text-[#1A6560] dark:text-[#34D399]">C</span>lassory
          </span>
        </div>
        {showTagline && !compact && (
          <div
            className={`mt-0.5 text-[10px] font-medium tracking-tight whitespace-nowrap ${
              dark ? 'text-white/60' : 'text-slate-500'
            }`}
          >
            One Classroom, Millions of Stories
          </div>
        )}
      </div>
    </div>
  );
};

interface BrandMarkProps {
  tenant?: TenantBranding | null;
  role?: UserRole;
  dark?: boolean;
  compact?: boolean;
  alwaysShowClassory?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  tenant,
  role,
  dark = false,
  compact = false,
  alwaysShowClassory = true,
}) => {
  // In the reference Classory app screenshots, the sidebar always displays the Classory logo,
  // while the school tenant workspace is proudly displayed in the top bar capsule.
  if (alwaysShowClassory || !tenant) {
    return <ClassoryLogo dark={dark} compact={compact} showTagline={!compact} />;
  }

  const isWhiteLabeledForUser =
    Boolean(tenant?.hideClassoryBranding) && (role === 'student' || role === 'parent');

  if (isWhiteLabeledForUser && tenant.logoUrl) {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src={tenant.logoUrl}
          alt={tenant.name}
          referrerPolicy="no-referrer"
          className="h-8 w-8 rounded-lg object-cover shrink-0 border border-slate-200"
        />
        <span className={`text-base font-bold tracking-tight truncate ${dark ? 'text-white' : 'text-slate-800'}`}>
          {tenant.shortName}
        </span>
      </div>
    );
  }

  return <ClassoryLogo dark={dark} compact={compact} showTagline={!compact} />;
};

interface ManagingWorkspacePillProps {
  tenant: TenantBranding;
  className?: string;
}

/**
 * Top-bar workspace capsule as shown in original Classory screenshots:
 * [Building2] Managing workspace <SchoolName>
 */
export const ManagingWorkspacePill: React.FC<ManagingWorkspacePillProps> = ({ tenant, className = '' }) => {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full bg-[#16211E] text-white px-3.5 py-1.5 text-xs font-medium border border-emerald-950/40 shadow-xs select-none ${className}`}
    >
      <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      <span className="text-slate-300 font-normal">Managing workspace</span>
      <span className="font-semibold text-white truncate max-w-[160px] sm:max-w-[240px]">
        {tenant.shortName || tenant.name}
      </span>
    </div>
  );
};
