import { redirect } from 'next/navigation'

// /masa → Masa 1 (implicit, pagina de lucru by default). Mesele: /masa/1 … /masa/5
export default function MasaPage() {
  redirect('/masa/1')
}
