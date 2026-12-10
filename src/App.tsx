import { createBrowserRouter, RouterProvider } from 'react-router'
import { installPageMotion } from '@/lib/page-motion'
import { routes } from '@/router'

const router = createBrowserRouter(routes)
// Kalimet mes faqeve: para `RouterProvider`, që drejtimi të vendoset para fotografimit të faqes.
installPageMotion(router)

export function App() {
  return <RouterProvider router={router} />
}
