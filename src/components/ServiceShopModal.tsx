// Interactive City Services, Grocery, Medical, Barber/Boutique, Auto & Bike/Moto Showroom Modal
import React, { useState } from 'react';
import { getServiceCatalogForVenue, type ServiceItem } from '../game/serviceCatalog';
import type { Game, HudState } from '../game/Game';

interface ServiceShopModalProps {
  game: Game;
  hud: HudState;
}

export const ServiceShopModal: React.FC<ServiceShopModalProps> = ({ game, hud }) => {
  const shop = hud.serviceShop;
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (!shop) return null;
  const catalog = getServiceCatalogForVenue(shop.kind, shop.name);
  if (!catalog) return null;

  const totalFunds = hud.money + hud.bankBalance;

  const handleBuy = (item: ServiceItem) => {
    const res = game.buyServiceItem(item.id);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div
      data-testid="service-shop-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4 select-none"
      onClick={() => game.closeServiceShop()}
    >
      <div
        className="w-[min(760px,95vw)] max-h-[88vh] overflow-hidden rounded-2xl border border-white/15 bg-[#0c111a] text-white shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4"
          style={{ borderTop: `4px solid ${catalog.accentHex}` }}
        >
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.26em] text-amber-300/90">
              SAN NOVA SERVICES · {(shop.name || catalog.title).toUpperCase()}
            </div>
            <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-white">
              {catalog.title}
            </h2>
            <p className="text-xs text-slate-300/80">{catalog.subtitle}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-white/10 bg-[#131b29] px-3.5 py-2 text-right">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Available Funds
              </div>
              <div className="flex items-baseline justify-end gap-2.5">
                <span className="text-sm font-extrabold text-emerald-400">
                  Cash ${hud.money.toLocaleString()}
                </span>
                <span className="text-xs font-bold text-sky-300">
                  Card ${hud.bankBalance.toLocaleString()}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => game.closeServiceShop()}
              className="rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-white/20"
            >
              Exit (Esc)
            </button>
          </div>
        </div>

        {/* Receipt / Feedback Banner */}
        {feedback && (
          <div
            data-testid="service-shop-feedback"
            className={`border-b px-6 py-2.5 text-xs font-bold ${
              feedback.ok
                ? 'border-emerald-500/30 bg-emerald-950/70 text-emerald-200'
                : 'border-rose-500/30 bg-rose-950/70 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Item Grid */}
        <div className="grid grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          {catalog.items.map((item) => {
            const canAfford = totalFunds >= item.price;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#121926] p-4 transition hover:border-white/25"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="rounded px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white"
                      style={{ backgroundColor: catalog.accentHex }}
                    >
                      {item.category}
                    </span>
                    <span className="gta-font text-xl text-emerald-400">
                      ${item.price.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2 text-sm font-extrabold text-white">{item.name}</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-slate-300/85">
                    {item.subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid={`service-buy-${item.id}`}
                  disabled={!canAfford}
                  onClick={() => handleBuy(item)}
                  className={`w-full rounded-lg px-3 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
                    canAfford
                      ? 'bg-amber-400 text-black hover:bg-amber-300'
                      : 'cursor-not-allowed bg-white/10 text-white/40'
                  }`}
                >
                  {canAfford ? `Purchase · $${item.price.toLocaleString()}` : 'Insufficient Funds'}
                </button>
              </div>
            );
          })}
        </div>

        {/* Footer Note */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#090d14] px-6 py-2.5 text-[11px] text-slate-400">
          <span>Cash is deducted first; NovaBank Debit Card covers any remaining balance automatically.</span>
          <span className="font-bold text-slate-300">HP {hud.hp} · ARMOR {hud.armor}</span>
        </div>
      </div>
    </div>
  );
};
