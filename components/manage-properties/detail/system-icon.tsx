import { createElement } from "react";
import { Droplet, Fan, Flame, House, Zap, Wrench, Sun, Waves, Refrigerator, WashingMachine, DoorClosed } from "lucide-react";
import { getSystemTone, type SystemSummary } from "@/lib/home-systems";
import "./systems.css";

/** Type takes precedence; word boundaries keep AC from matching e.g. appliance. */
export function getSystemIcon(system: { system_type?: string | null; type?: string | null; name?: string | null }) {
  const label = (system.system_type?.trim() || system.type?.trim() || system.name || "").toLowerCase().replace(/[_-]+/g, " ");
  if (/water heat|tankless/.test(label)) return Droplet;
  if (/hvac|air handler|\bac\b|a\/c|heat pump|condenser|air conditioning/.test(label)) return Fan;
  if (/furnace|boiler|heater/.test(label)) return Flame;
  if (/roof|shingle/.test(label)) return House;
  if (/electrical|panel|breaker/.test(label)) return Zap;
  if (/plumbing|pipe|sewer|septic/.test(label)) return Wrench;
  if (/solar/.test(label)) return Sun;
  if (/pool|\bspa\b/.test(label)) return Waves;
  if (/fridge|refrigerator|appliance/.test(label)) return Refrigerator;
  if (/washer|dryer/.test(label)) return WashingMachine;
  if (/garage door|window|door/.test(label)) return DoorClosed;
  return Wrench;
}

export function SystemIcon({ system }: { system: SystemSummary }) {
  const Icon = getSystemIcon(system);
  return <span aria-hidden="true" className={`system-icon system-tone-${getSystemTone(system)}`}>{createElement(Icon, { size:20, strokeWidth:2, strokeLinecap:"round", strokeLinejoin:"round", focusable:"false" })}</span>;
}
