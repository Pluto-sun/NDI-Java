import type { ReactNode } from 'react';
import { BrandLogo } from './BrandLogo';
export function AuthSplitShell({
  children,
  headline,
  description,
  titleId,
  testId,
}: {
  children: ReactNode;
  headline: ReactNode;
  description: string;
  titleId: string;
  testId?: string;
}) {
  return (
    <main
      data-testid={testId}
      className="ndi-antd-scope"
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: 'minmax(0,1.2fr) minmax(420px,1fr)',
        background: 'white',
      }}
    >
      <div
        style={{
          padding: '10vh 7vw',
          background: 'linear-gradient(145deg,#fff 20%, #fff0f0)',
          borderTop: '6px solid #D61F26',
        }}
      >
        <BrandLogo login />
        <h1
          style={{
            fontSize: 'clamp(36px,4vw,60px)',
            marginTop: '14vh',
            lineHeight: 1.3,
            color: '#D61F26',
          }}
        >
          {headline}
        </h1>
        <p>{description}</p>
      </div>
      <section
        style={{ display: 'grid', placeItems: 'center', padding: 32 }}
        aria-labelledby={titleId}
      >
        {children}
      </section>
    </main>
  );
}
