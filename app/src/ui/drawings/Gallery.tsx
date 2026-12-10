// Every drawing on one page, to check them by eye. Development only, in the browser: open the app with ?gallery.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { units } from '../../content';
import { colors } from '../theme';
import { Character } from '../Character';
import { Drawing, PersonDrawing, WhereDrawing, canDrawWhere } from './Drawing';
import type { Mood } from './people';
import { PLACES, type WherePlace, type WhereRel } from './things';

const NAMES = ['map', 'chair', 'boat', 'basket', 'door', 'bridge', 'dad', 'mum', 'sibling', 'child'];
const MOODS: Mood[] = ['smile', 'happy', 'sad', 'sleepy', 'ouch', 'sick'];

export function Gallery() {
  const characters = units.flatMap((u) => Object.entries(u.characters ?? {}).map(([k, c]) => ({ key: `${u.id}/${k}`, ...c })));
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Row title="Things and family">{NAMES.map((n) => <Cell key={n} label={n}><Drawing name={n} size={110} /></Cell>)}</Row>
      <Row title="Where is the map?">
        {(Object.keys(PLACES) as WherePlace[]).flatMap((place) =>
          (['on', 'under', 'in', 'behind'] as WhereRel[]).filter((w) => canDrawWhere('map', w, place)).map((w) => (
            <Cell key={`${place}-${w}`} label={`${w} ${place}`}><WhereDrawing thing="map" where={w} place={place} size={110} /></Cell>
          )),
        )}
      </Row>
      <Row title="Characters">
        {characters.map((c) => <Cell key={c.key} label={c.name}>{c.look ? <PersonDrawing look={c.look} size={110} /> : <Text style={{ fontSize: 60 }}>{c.emoji}</Text>}</Cell>)}
      </Row>
      <Row title="In a scene">{characters.slice(0, 4).map((c) => <Character key={c.key} info={c} />)}</Row>
      <Row title="Moods">{MOODS.map((m) => <Cell key={m} label={m}><PersonDrawing look={{ child: true, hair: 'curly', hairColor: '#2E2018' }} mood={m} size={110} /></Cell>)}</Row>
    </ScrollView>
  );
}

function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.row}>{children}</View>
    </View>
  );
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.cell}>
      {children}
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 18, backgroundColor: colors.cream },
  title: { fontSize: 20, fontWeight: '900', color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: 130, alignItems: 'center', padding: 6, backgroundColor: colors.white, borderRadius: 12, borderWidth: 2, borderColor: '#E4DCCB' },
  label: { fontSize: 12, fontWeight: '700', color: colors.inkSoft },
});
