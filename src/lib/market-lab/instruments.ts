export type Instrument = {
  symbol: string;
  name: string;
  group: string;
  description: string;
  source: string;
};

function asset(symbol: string, name: string, group: string, description: string, source = 'Yahoo Finance'): Instrument {
  return { symbol, name, group, description, source };
}

const fx = (symbol: string, name: string, description: string) => asset(symbol, name, 'Currencies', description);
const energy = (symbol: string, name: string, description: string) => asset(symbol, name, 'Energy', description);
const metal = (symbol: string, name: string, description: string) => asset(symbol, name, 'Metals', description);
const stock = (symbol: string, name: string, description: string) => asset(symbol, name, 'US stocks', description+' Quoted in USD per share.');

export const catalogue = [
  fx('AUDUSD=X', 'AUD/USD', 'US dollars per Australian dollar. A rise means the Australian dollar strengthened against the US dollar.'),
  fx('EURUSD=X', 'EUR/USD', 'US dollars per euro. A rise means the euro strengthened against the US dollar.'),
  fx('GBPUSD=X', 'GBP/USD', 'US dollars per British pound. A rise means sterling strengthened against the US dollar.'),
  fx('JPY=X', 'USD/JPY', 'Japanese yen per US dollar. A rise means the yen weakened against the US dollar.'),
  fx('CAD=X', 'USD/CAD', 'Canadian dollars per US dollar. A rise means the Canadian dollar weakened against the US dollar.'),
  fx('CHF=X', 'USD/CHF', 'Swiss francs per US dollar. A rise means the franc weakened against the US dollar.'),
  fx('NZDUSD=X', 'NZD/USD', 'US dollars per New Zealand dollar. A rise means the New Zealand dollar strengthened against the US dollar.'),
  energy('CL=F', 'WTI crude oil', 'West Texas Intermediate crude oil futures, a US oil benchmark quoted in USD per barrel.'),
  energy('BZ=F', 'Brent crude oil', 'Brent crude oil futures, an international oil benchmark quoted in USD per barrel.'),
  energy('NG=F', 'Natural gas', 'Henry Hub natural gas futures, a US benchmark quoted in USD per million British thermal units (MMBtu).'),
  metal('GC=F', 'Gold', 'Gold futures quoted in US dollars per troy ounce. Contract changes can affect returns.'),
  metal('SI=F', 'Silver', 'Silver futures quoted in US dollars per troy ounce. Contract changes can affect returns.'),
  metal('HG=F', 'Copper', 'Copper futures quoted in US dollars per pound. Contract changes can affect returns.'),
  asset('ES=F', 'E-mini S&P 500', 'Index futures', 'US equity futures tracking the S&P 500. Quoted in index points.'),
  asset('NQ=F', 'E-mini Nasdaq-100', 'Index futures', 'US equity futures tracking the Nasdaq-100. Quoted in index points.'),
  asset('ZW=F', 'Wheat', 'Agriculture', 'Chicago soft red winter wheat futures quoted in US cents per bushel.'),
  asset('ZC=F', 'Corn', 'Agriculture', 'Corn futures quoted in US cents per bushel.'),
  stock('RTX', 'RTX', 'Aerospace and defence company producing engines, aircraft systems and missiles.'),
  stock('LMT', 'Lockheed Martin', 'Defence contractor producing military aircraft, missiles and space systems.'),
  stock('NOC', 'Northrop Grumman', 'Aerospace and defence company building aircraft, sensors and space systems.'),
  stock('GD', 'General Dynamics', 'Defence and aerospace company producing submarines, combat vehicles and business jets.'),
  stock('BA', 'Boeing', 'Manufacturer of commercial aircraft, military aircraft and space systems.'),
  stock('PLTR', 'Palantir', 'Software company providing data analysis platforms for governments and businesses.'),
  asset('BTC', 'Bitcoin', 'Crypto', 'US dollars per bitcoin, aggregated across exchanges by CoinGecko.', 'CoinGecko'),
  asset('ETH', 'Ethereum', 'Crypto', 'US dollars per ether, the native token of Ethereum, aggregated by CoinGecko.', 'CoinGecko'),
  asset('SOL', 'Solana', 'Crypto', 'US dollars per SOL, the native token of Solana, aggregated by CoinGecko.', 'CoinGecko'),
  asset('BTC-USD', 'Bitcoin / USD', 'Crypto', 'Yahoo Finance’s US dollar price for bitcoin. This feed has its own hourly history.'),
  asset('ETH-USD', 'Ethereum / USD', 'Crypto', 'Yahoo Finance’s US dollar price for ether. This feed has its own hourly history.'),
];

export const researchCatalogue = [
  asset('BTC-USD', 'Bitcoin / USD', 'Crypto', 'Bitcoin in US dollars. The study uses hourly closing prices from Coinbase Exchange.', 'Coinbase'),
  asset('ETH-USD', 'Ethereum / USD', 'Crypto', 'Ether in US dollars. The study uses hourly closing prices from Coinbase Exchange.', 'Coinbase'),
  asset('SP500', 'S&P 500', 'US indices', 'Daily closing level of the S&P 500, a broad index of large US companies. Returns exclude dividends.', 'FRED'),
  asset('NASDAQCOM', 'Nasdaq Composite', 'US indices', 'Daily closing level of the Nasdaq Composite, covering Nasdaq-listed shares. Returns exclude dividends.', 'FRED'),
];

export const instruments = catalogue.map(item => item.symbol);
export const bySymbol = Object.fromEntries(catalogue.map(item => [item.symbol, item]));
export const shortcuts = ['BTC', 'AUDUSD=X', 'EURUSD=X', 'CL=F', 'BZ=F', 'NG=F', 'GC=F'];
export type Quote = { symbol: string; price: number; observed: number };

export function findInstruments(items: Instrument[], query: string) {
  const normalize = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
  const q = normalize(query);
  return items.filter(item => [item.symbol,item.group,item.name,item.description,item.source].some(s => normalize(s).includes(q)));
}

export function formatPrice(symbol: string, price: number) {
  const places = symbol.endsWith('=X') ? (symbol === 'JPY=X' ? 3 : 5) : 2;
  return price.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: Math.max(places, 5) });
}
