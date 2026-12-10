import Link from "next/link";
import { ActivationCodeForm, ActivationForm } from "../auth-form";
import { BrandLogo } from "@/components/brand-logo";

export default async function ActivateAccountPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><BrandLogo /></div><span className="eyebrow">Activación segura</span><h1>Crea tu contraseña</h1><p>{token ? "Solo tú defines la contraseña de acceso. El enlace se puede usar una vez." : "Ingresa el correo y el código de seis dígitos de tu invitación. El código vence en 30 minutos."}</p>{token ? <><ActivationForm token={token} /><Link className="auth-footer-link" href="/activar-cuenta">Usar código de verificación</Link></> : <ActivationCodeForm />}<Link className="auth-footer-link" href="/iniciar-sesion">Ir al inicio de sesión</Link></section></main>;
}
