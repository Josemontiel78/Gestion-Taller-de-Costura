import React from 'react';
import { ArrowRight, Scissors } from 'lucide-react';
import { ASSETS } from '../utils/formatters';
import { ImageWithFallback } from './ImageWithFallback';

interface Props {
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export const LandingAuth: React.FC<Props> = ({ onSignIn, loading, error }) => {
  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#1C1F26] flex flex-col">
      {/* Top Bar Contract: 3 exact zones */}
      <header className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex items-center justify-between gap-4 sm:gap-8 border-b border-[#E5E2DC]">
        <a
          href="#inicio"
          className="font-display text-2xl font-semibold tracking-tight text-[#1F364D] whitespace-nowrap shrink-0"
        >
          BASTA LU
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5B616E]">
          <a href="#frentes" className="hover:text-[#1C1F26] transition-colors whitespace-nowrap shrink-0">
            Frentes
          </a>
          <a href="#taller" className="hover:text-[#1C1F26] transition-colors whitespace-nowrap shrink-0">
            Taller y OT
          </a>
          <a href="#cursos" className="hover:text-[#1C1F26] transition-colors whitespace-nowrap shrink-0">
            Cursos
          </a>
          <a href="#tienda" className="hover:text-[#1C1F26] transition-colors whitespace-nowrap shrink-0">
            Tienda
          </a>
        </nav>

        <button
          type="button"
          onClick={onSignIn}
          disabled={loading}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          {loading ? 'Ingresando...' : 'Ingresar al taller'}
        </button>
      </header>

      <main id="inicio" className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 lg:py-14 space-y-12 sm:space-y-16">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#B5851B] mb-3 tracking-wide">
              Atelier textil · Arreglos · Upcycling
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] font-medium text-[#1C1F26] mb-5">
              Cuando la reparación toma sentido.
            </h1>
            <p className="text-[15px] text-[#5B616E] leading-relaxed mb-7 max-w-[46ch]">
              Reemplaza la planilla de cálculo por un sistema ordenado para gestionar órdenes de trabajo, clientes sin duplicados, valores con costos reales, cursos y venta de telas y ropa reciclada.
            </p>

            {error && (
              <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3.5 py-2.5 mb-4">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={loading}
                className="inline-flex items-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-[#1F364D] rounded-lg hover:bg-[#172A3C] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {loading ? 'Conectando...' : 'Continuar con Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#frentes"
                className="text-sm font-medium text-[#1F364D] hover:underline underline-offset-4 whitespace-nowrap"
              >
                Ver los 3 frentes
              </a>
            </div>
          </div>

          <div className="lg:col-span-7 overflow-hidden rounded-xl border border-[#E5E2DC] bg-[#F0EDE7] min-h-[280px] lg:min-h-[420px]">
            <ImageWithFallback
              src={ASSETS.hero}
              alt="Taller de costura y reparación BASTA LU con luz natural, máquina doméstica y telas de lino e índigo"
              className="w-full h-full object-cover"
              fallbackLabel="Taller BASTA LU"
            />
          </div>
        </section>

        {/* Full-width 3 Fronts Strip */}
        <section id="frentes" className="border-t border-[#E5E2DC] pt-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#1C1F26]">
                Una operación en tres frentes
              </h2>
              <p className="text-sm text-[#5B616E] mt-1.5">
                Todo conectado en la nube con cálculo de márgenes, alertas de entrega y WhatsApp en 1 clic.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article id="taller" className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-[#F0EDE7] overflow-hidden">
                <ImageWithFallback
                  src={ASSETS.cursoUpcycling}
                  alt="Reparación visible y upcycling en jeans vintage"
                  className="w-full h-full object-cover"
                  fallbackLabel="Taller y Reparación"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs text-[#5B616E] mb-1">01 · Taller y Reparación</p>
                <h3 className="font-display text-xl font-medium text-[#1C1F26] mb-2">
                  Órdenes de trabajo y CRM
                </h3>
                <p className="text-sm text-[#5B616E] leading-relaxed">
                  Clientes sin duplicados, prendas dinámicas con opción por cotizar, costos por servicio, alertas de fechas y 3 plantillas de WhatsApp.
                </p>
              </div>
            </article>

            <article id="cursos" className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-[#F0EDE7] overflow-hidden">
                <ImageWithFallback
                  src={ASSETS.cursoBasico}
                  alt="Clase de costura básica en máquina doméstica sobre mesa de madera"
                  className="w-full h-full object-cover"
                  fallbackLabel="Cursos de Costura"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs text-[#5B616E] mb-1">02 · Cursos de Costura</p>
                <h3 className="font-display text-xl font-medium text-[#1C1F26] mb-2">
                  Cupos, abonos y talleres
                </h3>
                <p className="text-sm text-[#5B616E] leading-relaxed">
                  Control de sesiones, alumnas inscritas, costo de materiales, saldos pendientes y aviso directo por WhatsApp.
                </p>
              </div>
            </article>

            <article id="tienda" className="bg-white border border-[#E5E2DC] rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-[#F0EDE7] overflow-hidden">
                <ImageWithFallback
                  src={ASSETS.tiendaReciclada}
                  alt="Chaqueta patchwork reciclada de mezclilla y lino"
                  className="w-full h-full object-cover"
                  fallbackLabel="Tienda y Ropa Reciclada"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs text-[#5B616E] mb-1">03 · Tienda y Reciclaje</p>
                <h3 className="font-display text-xl font-medium text-[#1C1F26] mb-2">
                  Telas, accesorios y upcycling
                </h3>
                <p className="text-sm text-[#5B616E] leading-relaxed">
                  Inventario por metro o pieza única, costo versus precio de venta y registro rápido con descuento de stock.
                </p>
              </div>
            </article>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 border-t border-[#E5E2DC] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5B616E]">
        <div className="flex items-center gap-2">
          <Scissors className="w-3.5 h-3.5" strokeWidth={1.6} />
          <span>BASTA LU · Cuando la reparación toma sentido</span>
        </div>
        <span>Gestión persistente en la nube con acceso privado</span>
      </footer>
    </div>
  );
};
