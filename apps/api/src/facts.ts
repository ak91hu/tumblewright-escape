/** The secret of the Helpdesk bot: a day on which something odd happened in computing. The PIN is its date, DDMMYY. */
export interface Fact { pin: string; date: string; text: string }

export const FACTS: Fact[] = [
  { pin: '090947', date: '9 September 1947', text: 'Engineers found a moth stuck in a relay of their computer. They taped it into the logbook as the “first actual case of bug being found”.' },
  { pin: '291069', date: '29 October 1969', text: 'The first message between two distant computers was meant to be “login”. The system crashed after two letters, so it said “lo”.' },
  { pin: '190982', date: '19 September 1982', text: 'A scientist suggested typing :-) to mark the jokes on a university message board.' },
  { pin: '031292', date: '3 December 1992', text: 'The first text message travelled from a computer to a mobile phone. It said “Merry Christmas”.' },
  { pin: '030578', date: '3 May 1978', text: 'The first junk mail went out to about 400 people at once. Many of them complained.' },
  { pin: '021188', date: '2 November 1988', text: 'A small program copied itself much faster than its author had planned and slowed down thousands of computers. It was the first famous internet worm.' },
  { pin: '091268', date: '9 December 1968', text: 'An audience saw a computer mouse for the first time. The very first one had been carved from wood.' },
  { pin: '060891', date: '6 August 1991', text: 'The web was announced to the public. The first website explained what the web is.' },
  { pin: '190138', date: '19 January 2038', text: 'On this day old 32-bit clocks will run out of seconds and jump back to the year 1901.' },
  { pin: '040696', date: '4 June 1996', text: 'A rocket destroyed itself about 40 seconds after launch, because its software squeezed a large number into 16 bits.' },
  { pin: '230999', date: '23 September 1999', text: 'A space probe was lost at Mars. One team had calculated in pounds, the other one in newtons.' },
  { pin: '030473', date: '3 April 1973', text: 'The first call from a handheld mobile phone. The engineer rang a rival to show off.' },
  { pin: '260674', date: '26 June 1974', text: 'The first bar code was scanned in a supermarket. It was on a pack of chewing gum.' },
  { pin: '220801', date: '22 August 2001', text: 'The first webcam was switched off. For years it had shown one thing: whether there was coffee in the pot.' },
  { pin: '100296', date: '10 February 1996', text: 'A computer won a game of chess against the reigning world champion for the first time.' },
  { pin: '010183', date: '1 January 1983', text: 'The early internet switched to the common language that its computers still speak today.' },
];
export const factOf = (pin: string): Fact => FACTS.find((f) => f.pin === pin)!;
