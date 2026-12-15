export type ProxyProviderPromo = {
  code: string;
  label: string;
};

export type ProxyProvider = {
  id: string;
  name: string;
  url: string;
  logo: string;
  logoClassName: string;
  accentClassName: string;
  pitch: string;
  promoCodes: ProxyProviderPromo[];
};

export const PROXY_PROVIDERS: ProxyProvider[] = [
  {
    id: 'nodemaven',
    name: 'NodeMaven',
    url: 'https://go.nodemaven.com/Saifyxprotooloct',
    logo: '/nodemaven-square-icon.png',
    logoClassName: 'bg-white',
    accentClassName: 'bg-teal-500',
    pitch: 'Top-quality scraping IPs with ZIP targeting, 99.9% uptime, and no KYC.',
    promoCodes: [
      { code: 'HEADLESSX35', label: '35% off Mobile & Residential' },
      { code: 'HEADLESSX40', label: '40% off ISP (Static)' },
      { code: 'HEADLESSX2X', label: '2X traffic for Black Friday' },
    ],
  },
  {
    id: 'mangoproxy',
    name: 'Mango Proxy',
    url: 'https://mangoproxy.com/prod-isp-static/?utm_source=saifyxpro&utm_medium=partner&utm_campaign=saifyxpro_github',
    logo: '/mangoproxy-square-icon.png',
    logoClassName: 'bg-black',
    accentClassName: 'bg-amber-500',
    pitch: 'Residential, ISP, datacenter, and mobile proxies over HTTP(S) or SOCKS5.',
    promoCodes: [{ code: 'SAIFYXPRO', label: '8% off Static ISP Proxies' }],
  },
  {
    id: 'proxyseller',
    name: 'Proxy-Seller',
    url: 'https://proxy-seller.com/?partner=E5FB3EA69BA34208',
    logo: '/proxyseller-logo.png',
    logoClassName: 'bg-[#041a26]',
    accentClassName: 'bg-emerald-500',
    pitch: 'Residential, ISP, IPv4, and IPv6 proxies in 220+ locations, rotating or sticky.',
    promoCodes: [{ code: 'HEADLESSX', label: '15% off ISP, IPv4, and residential' }],
  },
  {
    id: 'cyberyozh',
    name: 'CyberYozh App',
    url: 'https://app.cyberyozh.com/',
    logo: '/cyberyozh-logo.png',
    logoClassName: 'bg-white',
    accentClassName: 'bg-purple-500',
    pitch: 'Unlimited LTE/5G mobile plus 100M+ residential and ISP IPs in 195+ countries.',
    promoCodes: [],
  },
  {
    id: 'byteful',
    name: 'Byteful',
    url: 'https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=headlessx_github_sponsorship',
    logo: '/byteful-logo.png',
    logoClassName: 'bg-white',
    accentClassName: 'bg-indigo-500',
    pitch: 'Ethically sourced, UK-built proxies: 35M+ IPs in 195+ countries, no traffic expiry.',
    promoCodes: [{ code: 'HEADLESSX10', label: '10% off residential proxies' }],
  },
];
