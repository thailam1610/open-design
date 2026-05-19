import type { ReactNode } from 'react';

export const metadata = {
  title: 'Open Design Cloud',
  description: 'Team-mode design product with SSO.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
