export type Rides = { uberThere: string; uberHome: string; bolt: string; address: string };
export type Shuttle = {
  id: string;
  pickupPoint: string;
  pickupArea: string;
  departAt: string;
  returnAt?: string | null;
  seats: number;
  seatsLeft: number;
  price: number;
  active: boolean;
};
export type EventTransport = { rides: Rides; shuttles: Shuttle[] };
export type MyShuttle = {
  id: string;
  seats: number;
  amount: number;
  pickupPoint: string;
  departAt: string;
  returnAt?: string | null;
  boardedAt?: string | null;
  orderStatus: string;
} | null;
export type LiftMatch = { id: string; kind: "driver" | "rider"; area: string; seats: number; firstName: string; phone: string; status: string };
export type LiftRequest = { id: string; area: string; firstName: string; kind: string };
export type Lifts = { mine: { id?: string; kind?: string; area?: string }; matches: LiftMatch[]; requests: LiftRequest[] };

/** Seats left as words for the picker. */
export function seatsLeftText(n: number) {
  if (n <= 0) return "Full";
  return n === 1 ? "1 seat left" : `${n} seats left`;
}
