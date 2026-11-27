import { useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { EmptyState, PageHeader } from '../components/PageHeader';
import { SeriesForm } from '../components/SeriesForm';
import { BackLink } from '../components/ui';
import { getSeries, updateSeries } from '../db/series';
import { toSeriesFormValues } from '../domain/seriesForm';

export function SeriesEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  // null = noch am Laden, undefined = nicht gefunden
  const series = useLiveQuery(async () => (await getSeries(id)) ?? undefined, [id], null);

  if (series === null) return null;
  if (series === undefined) {
    return (
      <>
        <BackLink to="/serien">Serien</BackLink>
        <EmptyState>Diese Serie gibt es nicht (mehr).</EmptyState>
      </>
    );
  }

  return (
    <>
      <BackLink to={`/serien/${id}`}>Zurück zur Serie</BackLink>
      <PageHeader title="Serie bearbeiten" />
      <SeriesForm
        key={series.id}
        initialValues={toSeriesFormValues(series)}
        submitLabel="Änderungen speichern"
        onSubmit={async (input) => {
          await updateSeries(series.id, input);
          navigate(`/serien/${series.id}`, { replace: true });
        }}
      />
    </>
  );
}
