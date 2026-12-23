import type { ReactNode } from 'react';

type IconProps = { size?: number; className?: string; title?: string };

function Svg({
  size = 20,
  className,
  title,
  children,
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export const IconHome = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" />
  </Svg>
);

export const IconCalendar = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M8 3.5v3M16 3.5v3M3.5 10h17" />
  </Svg>
);

export const IconUser = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 19.5c1.8-3.2 4.1-4.8 7-4.8s5.2 1.6 7 4.8" />
  </Svg>
);

export const IconSun = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3.5" />
    <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6" />
  </Svg>
);

export const IconMoon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19.5 13.2A7.5 7.5 0 1 1 10.8 4.5 6 6 0 0 0 19.5 13.2Z" />
  </Svg>
);

export const IconMonitor = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="4.5" width="17" height="12" rx="2" />
    <path d="M8 20.5h8M12 16.5v4" />
  </Svg>
);

export const IconShield = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5 19 6.5v5.2c0 4.4-2.9 7.5-7 9.3-4.1-1.8-7-4.9-7-9.3V6.5l7-3Z" />
    <path d="m9 12 2.1 2.1L15.5 9.7" />
  </Svg>
);

export const IconWifi = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.2a9.5 9.5 0 0 1 14 0" />
    <path d="M8.2 15.2a5.2 5.2 0 0 1 7.6 0" />
    <circle cx="12" cy="18.5" r="1.2" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconWifiOff = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.2a9.5 9.5 0 0 1 3.2-2.2M19 12.2a9.5 9.5 0 0 0-7.2-3.1" />
    <path d="M8.2 15.2a5.2 5.2 0 0 1 2-.9M15.8 15.2a5.2 5.2 0 0 0-1.3-.6" />
    <path d="m4 4 16 16" />
    <circle cx="12" cy="18.5" r="1.2" fill="currentColor" stroke="none" />
  </Svg>
);

export const IconClock = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
);

export const IconLogIn = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 12h10" />
    <path d="m16 8 4 4-4 4" />
    <path d="M14 4.5H7.5A2.5 2.5 0 0 0 5 7v10a2.5 2.5 0 0 0 2.5 2.5H14" />
  </Svg>
);

export const IconLogOut = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 12H4" />
    <path d="m8 8-4 4 4 4" />
    <path d="M10 4.5h6.5A2.5 2.5 0 0 1 19 7v10a2.5 2.5 0 0 1-2.5 2.5H10" />
  </Svg>
);

export const IconKey = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="8" cy="14" r="3.5" />
    <path d="M11 12.5 20 3.5M16.5 4.5l3 3" />
  </Svg>
);

export const IconEye = (p: IconProps) => (
  <Svg {...p}>
    <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="2.6" />
  </Svg>
);

export const IconEyeOff = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 3l18 18" />
    <path d="M10.6 10.7a2.6 2.6 0 0 0 3.7 3.7" />
    <path d="M6.3 6.5C4.3 7.8 2.5 12 2.5 12S6 17.5 12 17.5c1.5 0 2.9-.3 4.1-.8" />
    <path d="M14.1 6.7A9.4 9.4 0 0 1 12 6.5C6 6.5 2.5 12 2.5 12" />
    <path d="M17.7 9.8C19.6 11 21.5 12 21.5 12S18 17.5 12 17.5" />
  </Svg>
);

export const IconChevronLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="m14.5 6-5 6 5 6" />
  </Svg>
);

export const IconChevronRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="m9.5 6 5 6-5 6" />
  </Svg>
);

export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Svg>
);

export const IconAlert = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 9v4.5" />
    <circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none" />
    <path d="M10.2 4.5h3.6L20.5 18a1.8 1.8 0 0 1-1.6 2.7H5.1A1.8 1.8 0 0 1 3.5 18L10.2 4.5Z" />
  </Svg>
);

export const IconBriefcase = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="8" width="17" height="11.5" rx="2" />
    <path d="M9 8V6.5A1.5 1.5 0 0 1 10.5 5h3A1.5 1.5 0 0 1 15 6.5V8" />
    <path d="M3.5 13h17" />
  </Svg>
);

export const IconMail = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
    <path d="m4.5 8 7.5 5.5L19.5 8" />
  </Svg>
);

export const IconBadge = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="9" r="5" />
    <path d="M8.5 13.5 7 20.5l5-2.5 5 2.5-1.5-7" />
  </Svg>
);

export const IconSpark = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5 13.8 9l5.7 1.2-4.5 3.8 1.4 5.5L12 16.8l-4.4 2.7 1.4-5.5-4.5-3.8L10.2 9 12 3.5Z" />
  </Svg>
);

export const IconPalette = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5a8.5 8.5 0 1 0 0 17h1.2a2.4 2.4 0 0 0 2.3-3.1 2.2 2.2 0 0 1 2-3.1H18A5.5 5.5 0 0 0 12 3.5Z" />
    <circle cx="8.2" cy="10.2" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="11" cy="7.6" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="14.4" cy="8.4" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="8.8" cy="13.8" r="1.1" fill="currentColor" stroke="none" />
  </Svg>
);
