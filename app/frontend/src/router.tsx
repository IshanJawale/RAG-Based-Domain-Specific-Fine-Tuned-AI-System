import { createBrowserRouter, redirect } from 'react-router';
import { RouteError } from './routes/RouteError';

// The landing page (GSAP, scenes) and the app are separate chunks: /legal never downloads the landing code.
export const router = createBrowserRouter([
  {
    path: '/',
    // Old links such as /?chat=<id> keep working
    loader: ({ request }) => {
      const id = new URL(request.url).searchParams.get('chat');
      return id ? redirect(`/legal/${encodeURIComponent(id)}`) : null;
    },
    lazy: async () => ({ Component: (await import('./routes/Landing')).default }),
    errorElement: <RouteError />,
  },
  {
    path: '/legal',
    lazy: async () => ({ Component: (await import('./routes/AppShell')).default }),
    errorElement: <RouteError />,
    children: [
      {
        path: ':chatId?',
        lazy: async () => ({ Component: (await import('./routes/Chat')).default }),
      },
    ],
  },
  { path: '*', loader: () => redirect('/') },
]);
