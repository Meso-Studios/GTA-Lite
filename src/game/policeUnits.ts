// Pure police & SWAT tactical unit balancing, loadouts, and dispatch logic.
import type { WeaponId } from './terrain';

export type PoliceUnitRole = 'patrol' | 'swat';

export type PoliceGunId = Extract<
  WeaponId,
  'pistol' | 'revolver' | 'smg' | 'shotgun' | 'autoshotgun' | 'rifle' | 'carbine' | 'lmg' | 'sniper'
>;

export interface PoliceUnitLoadout {
  role: PoliceUnitRole;
  weapon: PoliceGunId;
  hp: number;
  dmg: number;
  accuracy: number;
  speed: number;
  sight: number;
  magSize: number;
  pellets: number;
  dropWeaponChance: number;
  dropAmmo: number;
  dropArmorChance: number;
}

/** Matte tactical dark navy-black paint used to identify armored SWAT vans. */
export const SWAT_VAN_PAINT = 0x0e1420;

/** Regular patrol officers are lightly armed (sidearms only, never rifles/SMGs/shotguns). */
export const REGULAR_PATROL_WEAPONS: readonly PoliceGunId[] = ['pistol'] as const;

/** SWAT tactical teams carry a heavy, multi-weapon arsenal scaling by wanted stars. */
export const SWAT_ARSENAL_BY_WANTED: Record<3 | 4 | 5, readonly PoliceGunId[]> = {
  3: ['smg', 'shotgun', 'carbine'],
  4: ['carbine', 'rifle', 'autoshotgun', 'smg'],
  5: ['carbine', 'lmg', 'autoshotgun', 'rifle', 'sniper'],
};

const SWAT_WEAPON_STATS: Record<
  PoliceGunId,
  { dmg: number; accuracy: number; magSize: number; pellets: number; dropAmmo: number; sight: number }
> = {
  pistol: { dmg: 3.4, accuracy: 0.66, magSize: 8, pellets: 1, dropAmmo: 24, sight: 42 },
  revolver: { dmg: 4.5, accuracy: 0.70, magSize: 6, pellets: 1, dropAmmo: 18, sight: 44 },
  smg: { dmg: 5.5, accuracy: 0.84, magSize: 28, pellets: 1, dropAmmo: 60, sight: 54 },
  shotgun: { dmg: 4.2, accuracy: 0.88, magSize: 8, pellets: 3, dropAmmo: 20, sight: 44 },
  autoshotgun: { dmg: 4.6, accuracy: 0.88, magSize: 12, pellets: 3, dropAmmo: 24, sight: 46 },
  rifle: { dmg: 7.2, accuracy: 0.90, magSize: 30, pellets: 1, dropAmmo: 60, sight: 64 },
  carbine: { dmg: 7.5, accuracy: 0.94, magSize: 30, pellets: 1, dropAmmo: 60, sight: 66 },
  lmg: { dmg: 7.8, accuracy: 0.86, magSize: 48, pellets: 1, dropAmmo: 90, sight: 66 },
  sniper: { dmg: 12.5, accuracy: 0.96, magSize: 6, pellets: 1, dropAmmo: 15, sight: 78 },
};

/** Returns a lightly armed regular patrol police officer loadout (sidearm only, lower damage & mag). */
export function buildPatrolCopLoadout(wanted: number): PoliceUnitLoadout {
  const w = Math.max(1, Math.min(5, Math.floor(wanted || 1)));
  return {
    role: 'patrol',
    weapon: 'pistol',
    hp: 50 + Math.min(2, w) * 3,
    dmg: 3.4,
    accuracy: 0.64 + w * 0.03,
    speed: 4.6,
    sight: 42,
    magSize: 8,
    pellets: 1,
    dropWeaponChance: 0.12,
    dropAmmo: 24,
    dropArmorChance: 0.25,
  };
}

/** Returns a heavily armed SWAT operator loadout rotating across the multi-gun tactical arsenal. */
export function buildSwatLoadout(wanted: number, squadIndex: number): PoliceUnitLoadout {
  const w = Math.max(3, Math.min(5, Math.floor(wanted || 3))) as 3 | 4 | 5;
  const pool = SWAT_ARSENAL_BY_WANTED[w];
  const weapon = pool[((squadIndex | 0) % pool.length + pool.length) % pool.length];
  const st = SWAT_WEAPON_STATS[weapon];
  return {
    role: 'swat',
    weapon,
    hp: 110 + w * 14,
    dmg: st.dmg,
    accuracy: Math.min(0.98, st.accuracy + (w - 3) * 0.03),
    speed: 5.2,
    sight: st.sight,
    magSize: st.magSize,
    pellets: st.pellets,
    dropWeaponChance: 0.55,
    dropAmmo: st.dropAmmo,
    dropArmorChance: 0.65,
  };
}

/** Determines whether the next dispatched police unit should be an armored SWAT tactical van. */
export function shouldDispatchSwatVan(
  wanted: number,
  activeSwatVans: number,
  activePatrolCars: number,
): boolean {
  if (wanted < 3) return false;
  if (wanted === 3) {
    // At 3 stars, deploy up to 2 SWAT vans alongside regular patrol cruisers
    return activeSwatVans < 2 && activeSwatVans <= activePatrolCars;
  }
  if (wanted === 4) {
    // At 4 stars, majority SWAT vans (up to 4)
    return activeSwatVans < 4 && activeSwatVans <= activePatrolCars + 1;
  }
  // At 5 stars, overwhelming SWAT tactical response (up to 6 armored vans)
  return activeSwatVans < 6;
}

/** Number of officers deployed from a police vehicle (patrol cruiser vs armored SWAT van). */
export function getVehicleDeploymentCount(isSwatVan: boolean, wanted: number): number {
  if (isSwatVan) return wanted >= 4 ? 4 : 3;
  return 2;
}

/** Determines whether an indoor breach wave deploys SWAT operators instead of regular patrol cops. */
export function shouldBreachUseSwat(wanted: number): boolean {
  return wanted >= 3;
}
