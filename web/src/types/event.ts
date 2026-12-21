export type TicketOption = {
  id: string;
  name: string;
  price: number;
  available: number | null;
  soldOut: boolean;
};

export type Event = {
  id: string;
  title: string;
  flyerUrl: string;
  organizerName: string;
  organizerLogoUrl?: string;
  startsAt: string;
  venueName: string;
  city: string;
  priceFrom: number | null;
  ticketUrl: string;
  tickets: TicketOption[];
  likes: number;
  comments: number;
  going: number;
  interested: number;
  isLiked: boolean;
  isSaved: boolean;
  isInterested: boolean;
  isGoing: boolean;
};
