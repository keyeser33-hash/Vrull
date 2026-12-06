import type { Messages, TranslationOf } from '../translate'

// Uji sipas motit (V127, SPEC §0.3n): Cilësimet › Uji dhe moti, shtesa te Sot. Çelësat: 'weather.*'.

export const sq = {
  'weather.title': 'Uji dhe moti',
  'weather.row.none': 'Pa qytet',
  'weather.city.title': 'Qyteti për motin',
  'weather.city.none': 'Pa qytet, objektivi i ujit nuk ndryshon me motin.',
  'weather.city.current': 'Qyteti i zgjedhur: {place}',
  'weather.city.remove': 'Hiq qytetin',
  'weather.search.label': 'Kërko qytetin',
  'weather.search.placeholder': 'P.sh. Tiranë',
  'weather.search.button': 'Kërko',
  'weather.search.offline': 'Kërkimi kërkon internet. Lidhu dhe provo përsëri.',
  'weather.search.failed': 'Kërkimi nuk u krye. Provo përsëri.',
  'weather.search.empty': 'Asnjë qytet nuk u gjet.',
  'weather.search.pick': 'Zgjidh {place}',
  'weather.rule.title': 'Si llogaritet shtesa',
  'weather.rule.body': 'Kur temperatura maksimale e ditës kalon 25°C, objektivi i ujit rritet me rreth 100 ml për çdo gradë mbi të, në gota 250 ml dhe jo më shumë se 1 L. Është një vlerësim i kujdesshëm nga Sawka et al. 2005 dhe IOM 2005; vlen vetëm për sot.',
  'weather.rule.privacy': 'Koordinatat e qytetit i dërgohen vetëm Open-Meteo-s, një herë në ditë. Vendndodhja e telefonit nuk përdoret.',
  'weather.privacy.title': 'Moti dhe qyteti',
  'weather.privacy.body': 'Qyteti që zgjedh te Uji dhe moti ruhet me emrin dhe koordinatat. Koordinatat i dërgohen Open-Meteo-s (pa çelës e pa emrin tënd) për të marrë temperaturën e ditës. Vendndodhja e telefonit nuk lexohet.',
  'weather.heat': '+{extra} L nga vapa ({temp}°C)',
  'weather.heat.spoken': 'Objektivi përfshin +{extra} L nga vapa, {temp} gradë',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'weather.title': 'Water and weather',
  'weather.row.none': 'No city',
  'weather.city.title': 'City for the weather',
  'weather.city.none': 'With no city, the water target does not change with the weather.',
  'weather.city.current': 'Chosen city: {place}',
  'weather.city.remove': 'Remove city',
  'weather.search.label': 'Search for a city',
  'weather.search.placeholder': 'e.g. Tirana',
  'weather.search.button': 'Search',
  'weather.search.offline': 'Searching needs internet. Connect and try again.',
  'weather.search.failed': 'The search did not go through. Try again.',
  'weather.search.empty': 'No city found.',
  'weather.search.pick': 'Choose {place}',
  'weather.rule.title': 'How the extra is worked out',
  'weather.rule.body': 'When the day’s highest temperature goes above 25°C, the water target rises by about 100 ml for every degree above it, in 250 ml glasses and by no more than 1 L. It is a cautious estimate based on Sawka et al. 2005 and IOM 2005, and applies to today only.',
  'weather.rule.privacy': 'The city’s coordinates are sent only to Open-Meteo, once a day. The phone’s location is not used.',
  'weather.privacy.title': 'Weather and city',
  'weather.privacy.body': 'The city you choose under Water and weather is saved with its name and coordinates. The coordinates are sent to Open-Meteo (no key and not your name) to get the day’s temperature. The phone’s location is never read.',
  'weather.heat': '+{extra} L from the heat ({temp}°C)',
  'weather.heat.spoken': 'The target includes +{extra} L from the heat, {temp} degrees',
}
