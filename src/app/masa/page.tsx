import { redirect } from 'next/navigation'

// /masa → Masa 1 (implicit). Cele trei mese: /masa/1, /masa/2, /masa/noua
export default function MasaPage() {
  redirect('/masa/1')
}
