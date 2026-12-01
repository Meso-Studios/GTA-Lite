// Pure deterministic catalog of city services, grocery goods, medical care, grooming,
// auto services, weapon shop gear, and Bike/Motorcycle showroom vehicles.
// Zero Three.js dependencies so UI, Game, and unit tests share one authoritative catalog.

export type ServiceShopKind =
  | 'grocery'
  | 'diner'
  | 'hospital'
  | 'shop'
  | 'clothing'
  | 'garage'
  | 'apartment'
  | 'bikeshop'
  | 'dealership'
  | 'gun';

export type ServiceEffectKind =
  | 'heal'
  | 'stamina_boost'
  | 'armor'
  | 'full_restore'
  | 'outfit_change'
  | 'grooming'
  | 'rest_hotel'
  | 'vehicle_repair'
  | 'vehicle_repaint'
  | 'vehicle_turbo'
  | 'clear_apb'
  | 'buy_vehicle'
  | 'buy_ammo'
  | 'buy_weapon';

export interface ServiceItem {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  category: string;
  effect: ServiceEffectKind;
  healAmt?: number;
  armorAmt?: number;
  staminaAmt?: number;
  speedBoostSec?: number;
  clearWantedStars?: number;
  vehicleType?: 'ebike' | 'motorcycle' | 'cruiser_moto' | 'sports' | 'suv' | 'sedan';
  paintHex?: number;
  weaponKey?: string;
  outfitTopHex?: number;
  outfitBottomHex?: number;
}

export interface ServiceCatalog {
  kind: ServiceShopKind;
  title: string;
  subtitle: string;
  accentHex: string;
  items: readonly ServiceItem[];
}

export const SERVICE_CATALOGS: Record<ServiceShopKind, ServiceCatalog> = {
  grocery: {
    kind: 'grocery',
    title: 'FreshMart 24/7 Grocery',
    subtitle: 'Fresh produce, cold drinks, deli meals & emergency kits',
    accentHex: '#15803d',
    items: [
      { id: 'gro_water', name: 'Electrolyte Energy Drink', subtitle: 'Full stamina refill + 35s sprint speed boost', price: 12, category: 'Beverages', effect: 'stamina_boost', staminaAmt: 100, speedBoostSec: 35, healAmt: 10 },
      { id: 'gro_fruit', name: 'Organic Produce Basket', subtitle: 'Fresh citrus, apples & greens (+30 Health)', price: 18, category: 'Produce', effect: 'heal', healAmt: 30, staminaAmt: 35 },
      { id: 'gro_deli', name: 'Hot Cuban Deli Sub & Chips', subtitle: 'Prepared at the deli counter (+55 Health, +50 Stamina)', price: 24, category: 'Deli', effect: 'heal', healAmt: 55, staminaAmt: 50 },
      { id: 'gro_snack', name: 'Trail Mix & Espresso Pack', subtitle: 'Quick pocket snacks (+20 Health, +60 Stamina)', price: 14, category: 'Snacks', effect: 'heal', healAmt: 20, staminaAmt: 60 },
      { id: 'gro_firstaid', name: 'Pharmacy First-Aid Kit', subtitle: 'Bandages, antiseptic & pain relief (+85 Health)', price: 65, category: 'Pharmacy', effect: 'heal', healAmt: 85 },
      { id: 'gro_family_bag', name: 'Weekly Grocery Haul', subtitle: 'Full Health & Stamina restoration', price: 95, category: 'Pantry', effect: 'full_restore', healAmt: 100, staminaAmt: 100 },
    ],
  },
  diner: {
    kind: 'diner',
    title: 'Bistro & Kitchen Counter',
    subtitle: 'Freshly cooked meals, cafecito & hearty entrees',
    accentHex: '#b45309',
    items: [
      { id: 'din_coffee', name: 'Double Cafecito Cortadito', subtitle: 'Instant full stamina + 45s brisk movement boost', price: 9, category: 'Coffee', effect: 'stamina_boost', staminaAmt: 100, speedBoostSec: 45, healAmt: 8 },
      { id: 'din_burger', name: 'House Smashburger Combo', subtitle: 'Hot off the flat-top (+50 Health, +40 Stamina)', price: 22, category: 'Grill', effect: 'heal', healAmt: 50, staminaAmt: 40 },
      { id: 'din_plate', name: 'Signature Platter & Drink', subtitle: 'Restores +75 Health & +15 fortitude armor', price: 38, category: 'Entree', effect: 'heal', healAmt: 75, armorAmt: 15, staminaAmt: 60 },
      { id: 'din_feast', name: 'Chef Tasting Feast', subtitle: 'Full 100 Health, 100 Stamina & +30 Armor', price: 72, category: 'Special', effect: 'full_restore', healAmt: 100, armorAmt: 30, staminaAmt: 100 },
    ],
  },
  hospital: {
    kind: 'hospital',
    title: 'San Nova Medical Care',
    subtitle: 'Licensed trauma treatment, recovery & combat med-packs',
    accentHex: '#0284c7',
    items: [
      { id: 'med_triage', name: 'Outpatient Patch-Up', subtitle: 'Treats scrapes and bruises (+50 Health)', price: 75, category: 'Clinic', effect: 'heal', healAmt: 50 },
      { id: 'med_trauma', name: 'Full Trauma Stabilization', subtitle: 'Restores 100% Health & 100% Stamina', price: 150, category: 'Emergency', effect: 'full_restore', healAmt: 100, staminaAmt: 100 },
      { id: 'med_stim', name: 'Epinephrine Recovery Shot', subtitle: 'Full stamina + 60s athletic sprint surge (+35 HP)', price: 95, category: 'Sports Med', effect: 'stamina_boost', healAmt: 35, staminaAmt: 100, speedBoostSec: 60 },
      { id: 'med_vest', name: 'Medical Trauma Kit + Kevlar', subtitle: 'Full 100 Health + 50 Tactical Armor', price: 240, category: 'Tactical', effect: 'full_restore', healAmt: 100, armorAmt: 50, staminaAmt: 100 },
    ],
  },
  shop: {
    kind: 'shop',
    title: 'Boutique, Barber & Outfitter',
    subtitle: 'Fresh wardrobe changes, grooming & armored street gear',
    accentHex: '#7c3aed',
    items: [
      { id: 'shp_haircut', name: 'Fresh Fade & Grooming', subtitle: 'New hairstyle/facial grooming & drops 1 wanted star', price: 75, category: 'Barber', effect: 'grooming', clearWantedStars: 1 },
      { id: 'shp_outfit', name: 'New Streetwear Outfit', subtitle: 'Fresh jacket & pants style — breaks police description!', price: 140, category: 'Apparel', effect: 'outfit_change', clearWantedStars: 1 },
      { id: 'shp_kevlar', name: 'Concealed Ballistic Vest', subtitle: 'Adds +65 Body Armor under your jacket', price: 290, category: 'Protection', effect: 'armor', armorAmt: 65 },
      { id: 'shp_heavy', name: 'Heavy Executive Armor', subtitle: 'Fills Body Armor to 100%', price: 460, category: 'Protection', effect: 'armor', armorAmt: 100 },
    ],
  },
  garage: {
    kind: 'garage',
    title: "Pay 'N Spray & Auto Service",
    subtitle: 'Bodywork repairs, custom paint, turbo tuning & plate swap',
    accentHex: '#dc2626',
    items: [
      { id: 'gar_repair', name: 'Full Chassis & Engine Repair', subtitle: 'Restores your active or nearby vehicle to 100% HP', price: 120, category: 'Repair', effect: 'vehicle_repair' },
      { id: 'gar_paint', name: 'Custom Metallic Respray', subtitle: 'Fresh coat of paint + breaks active police vehicle APB', price: 185, category: 'Paint', effect: 'vehicle_repaint', clearWantedStars: 1 },
      { id: 'gar_turbo', name: 'Stage-2 Turbo & Suspension Tune', subtitle: '+16% top speed & tighter acceleration on your vehicle', price: 650, category: 'Performance', effect: 'vehicle_turbo' },
      { id: 'gar_plates', name: 'Clean Plates & Heat Wash', subtitle: 'Clears up to 3 wanted stars & resets police APB', price: 320, category: 'Stealth', effect: 'clear_apb', clearWantedStars: 3 },
    ],
  },
  apartment: {
    kind: 'apartment',
    title: 'Resident Concierge & Services',
    subtitle: 'Rest in suite, room service & freshen up',
    accentHex: '#0f766e',
    items: [
      { id: 'apt_rest', name: 'Rest & Shower in Suite', subtitle: 'Full Health, Full Stamina, advances time 4h & cools 1 star', price: 140, category: 'Hospitality', effect: 'rest_hotel', healAmt: 100, staminaAmt: 100, clearWantedStars: 1 },
      { id: 'apt_roomsvc', name: 'Room Service Dinner Tray', subtitle: 'Delivered hot (+65 Health & +65 Stamina)', price: 45, category: 'Dining', effect: 'heal', healAmt: 65, staminaAmt: 65 },
      { id: 'apt_wardrobe', name: 'Change Clothes From Closet', subtitle: 'Swaps outfit & clears street-level recognition', price: 60, category: 'Wardrobe', effect: 'outfit_change', clearWantedStars: 1 },
    ],
  },
  bikeshop: {
    kind: 'bikeshop',
    title: 'San Nova Cycles & Moto Showroom',
    subtitle: 'Electric commuter e-bikes, street cruisers & superbikes — delivered outside',
    accentHex: '#0284c7',
    items: [
      { id: 'bk_ebike_teal', name: 'Volt City E-Bike (Ocean Teal)', subtitle: 'Silent 54 MPH electric boost commuter — agile on sidewalks & trails', price: 450, category: 'E-Bike', effect: 'buy_vehicle', vehicleType: 'ebike', paintHex: 0x0ea5a4 },
      { id: 'bk_ebike_amber', name: 'Volt City E-Bike (Solar Amber)', subtitle: 'High-torque urban e-bike with LED lamp & regenerative brake', price: 480, category: 'E-Bike', effect: 'buy_vehicle', vehicleType: 'ebike', paintHex: 0xf59e0b },
      { id: 'bk_cruiser', name: 'Leonida Iron Cruiser Motorcycle', subtitle: 'Classic V-twin chrome cruiser — deep torque & smooth highway ride', price: 1850, category: 'Motorcycle', effect: 'buy_vehicle', vehicleType: 'cruiser_moto', paintHex: 0x1e293b },
      { id: 'bk_sport_red', name: 'Apex RR-1000 Superbike (Crimson)', subtitle: '165 MPH race-spec sportbike with deep corner banking', price: 3400, category: 'Superbike', effect: 'buy_vehicle', vehicleType: 'motorcycle', paintHex: 0xdc2626 },
      { id: 'bk_sport_lime', name: 'Apex RR-1000 Superbike (Track Lime)', subtitle: 'Carbon-trimmed track edition superbike — fastest two-wheeler', price: 3650, category: 'Superbike', effect: 'buy_vehicle', vehicleType: 'motorcycle', paintHex: 0x65a30d },
      { id: 'bk_helmet', name: 'Carbon Moto Helmet & Jacket', subtitle: 'Adds +50 Impact & Ballistic Armor', price: 210, category: 'Gear', effect: 'armor', armorAmt: 50 },
    ],
  },
  dealership: {
    kind: 'dealership',
    title: 'Apex Motors Luxury Showroom',
    subtitle: 'Purchase performance coupes, SUVs, sedans & superbikes delivered curbside',
    accentHex: '#b91c1c',
    items: [
      { id: 'dl_sedan', name: 'Orion LX Executive Sedan', subtitle: 'Balanced 4-door street sedan parked outside', price: 1450, category: 'Sedan', effect: 'buy_vehicle', vehicleType: 'sedan', paintHex: 0x1e3a5f },
      { id: 'dl_suv', name: 'Titan Armored SUV', subtitle: 'Heavy off-road & farm-ready 4x4 with high hull durability', price: 2200, category: 'SUV', effect: 'buy_vehicle', vehicleType: 'suv', paintHex: 0x18181b },
      { id: 'dl_sports', name: 'Vortex GT Supercar', subtitle: 'Mid-engine V10 exotic sports coupe', price: 3800, category: 'Supercar', effect: 'buy_vehicle', vehicleType: 'sports', paintHex: 0xd97706 },
      { id: 'dl_moto', name: 'Apex RR-1000 Superbike', subtitle: 'Showroom-spec street superbike', price: 3400, category: 'Motorcycle', effect: 'buy_vehicle', vehicleType: 'motorcycle', paintHex: 0x2563eb },
    ],
  },
  gun: {
    kind: 'gun',
    title: 'Ammu-Nova Tactical Outfitter',
    subtitle: 'Licensed firearms, ammunition crates, grenades & ballistic armor',
    accentHex: '#991b1b',
    items: [
      { id: 'gun_ammo', name: 'Full Ammunition & Grenade Resupply', subtitle: 'Refills all owned firearms + grenades', price: 300, category: 'Ammo', effect: 'buy_ammo' },
      { id: 'gun_armor', name: 'Level-IV Tactical Plate Carrier', subtitle: 'Restores Body Armor to 100%', price: 400, category: 'Armor', effect: 'armor', armorAmt: 100 },
      { id: 'gun_smg', name: 'Micro-SMG Compact', subtitle: 'High rate-of-fire automatic submachine gun', price: 950, category: 'Firearm', effect: 'buy_weapon', weaponKey: 'smg' },
      { id: 'gun_shotgun', name: 'Pump Combat Shotgun', subtitle: 'Devastating close-quarters 12-gauge scattergun', price: 1200, category: 'Firearm', effect: 'buy_weapon', weaponKey: 'shotgun' },
      { id: 'gun_rifle', name: 'Tactical Carbine Rifle', subtitle: 'High-accuracy mid-to-long range assault rifle', price: 2100, category: 'Firearm', effect: 'buy_weapon', weaponKey: 'rifle' },
      { id: 'gun_sniper', name: 'Long-Range Marksman Sniper', subtitle: 'Variable-zoom bolt-action precision rifle', price: 3200, category: 'Firearm', effect: 'buy_weapon', weaponKey: 'sniper' },
    ],
  },
  clothing: {
    kind: 'clothing',
    title: 'Nova Couture & Fashion Apparel',
    subtitle: 'Designer clothing, streetwear, tailored suits & armored outerwear — changes your outfit live',
    accentHex: '#db2777',
    items: [
      { id: 'clo_resort', name: 'San Nova Coastal Linen Suit', subtitle: 'Breezy ivory & teal resort look — breaks police description (-1 star)', price: 165, category: 'Resort', effect: 'outfit_change', clearWantedStars: 1, outfitTopHex: 0x0ea5a4, outfitBottomHex: 0xe2dcd0 },
      { id: 'clo_street', name: 'Midnight Urban Streetwear Hoodie', subtitle: 'Charcoal heavyweight hoodie & tapered joggers (-1 star)', price: 115, category: 'Streetwear', effect: 'outfit_change', clearWantedStars: 1, outfitTopHex: 0x1f2937, outfitBottomHex: 0x111827 },
      { id: 'clo_exec', name: 'Cathedral Executive Tailored Suit', subtitle: 'Sharp midnight-navy blazer & slacks for boardrooms (-1 star)', price: 320, category: 'Luxury', effect: 'outfit_change', clearWantedStars: 1, outfitTopHex: 0x1e3a5f, outfitBottomHex: 0x172554 },
      { id: 'clo_sunset', name: 'Vice Sunset Silk Shirt & Chinos', subtitle: 'Coral-rose designer silk button-up & crisp cream chinos (-1 star)', price: 145, category: 'Casual', effect: 'outfit_change', clearWantedStars: 1, outfitTopHex: 0xe11d48, outfitBottomHex: 0xf1ece1 },
      { id: 'clo_bomber', name: 'Apex Gold & Black Bomber Jacket', subtitle: 'Satin varsity bomber with dark denim — +20 impact padding', price: 240, category: 'Outerwear', effect: 'outfit_change', armorAmt: 20, clearWantedStars: 1, outfitTopHex: 0xd97706, outfitBottomHex: 0x18181b },
      { id: 'clo_tactical', name: 'Kevlar-Lined Designer Trench Coat', subtitle: 'High-fashion graphite overcoat with +75 concealed body armor', price: 480, category: 'Armored', effect: 'outfit_change', armorAmt: 75, clearWantedStars: 2, outfitTopHex: 0x334155, outfitBottomHex: 0x0f172a },
    ],
  },
};

export interface SpendResult {
  ok: boolean;
  newCash: number;
  newBank: number;
  paidFrom: 'cash' | 'card' | 'split' | 'none';
  reason?: string;
}

/**
 * Deducts a service purchase from cash first, falling back seamlessly to NovaBank debit card
 * so players can spend money anywhere in the city using either cash on hand or bank balance.
 */
export function processServicePayment(cash: number, bank: number, price: number): SpendResult {
  const cost = Math.max(0, Math.round(price));
  if (cash + bank < cost) {
    return {
      ok: false,
      newCash: cash,
      newBank: bank,
      paidFrom: 'none',
      reason: `Need $${cost.toLocaleString()} (have $${(cash + bank).toLocaleString()} combined cash + card)`,
    };
  }
  if (cash >= cost) {
    return { ok: true, newCash: cash - cost, newBank: bank, paidFrom: 'cash' };
  }
  if (cash <= 0) {
    return { ok: true, newCash: 0, newBank: bank - cost, paidFrom: 'card' };
  }
  const rem = cost - cash;
  return { ok: true, newCash: 0, newBank: bank - rem, paidFrom: 'split' };
}

export function getServiceCatalog(kind: string): ServiceCatalog | null {
  if (kind in SERVICE_CATALOGS) {
    return SERVICE_CATALOGS[kind as ServiceShopKind];
  }
  return null;
}
