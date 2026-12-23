import type { ReactNode } from 'react';
import { IconSpark } from '../icons';

export default function Placeholder({
  title,
  note,
  icon,
}: {
  title: string;
  note?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="page-pad scrollable">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            <IconSpark size={13} />
            Portal module
          </div>
          <h1>{title}</h1>
          <p className="muted">
            {note ?? 'This section is scaffolded for the portal backbone. Full workflows come next.'}
          </p>
        </div>
      </header>
      <div className="coming">
        <div className="coming-icon">{icon ?? <IconSpark size={28} />}</div>
        <h2>Premium workspace ahead</h2>
        <p>This module will match the same advanced design system once its workflows are connected.</p>
      </div>
    </div>
  );
}
