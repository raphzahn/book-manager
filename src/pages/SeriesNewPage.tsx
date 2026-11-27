import { useNavigate } from 'react-router';
import { PageHeader } from '../components/PageHeader';
import { SeriesForm } from '../components/SeriesForm';
import { BackLink } from '../components/ui';
import { createSeries } from '../db/series';
import { EMPTY_SERIES_FORM } from '../domain/seriesForm';

export function SeriesNewPage() {
  const navigate = useNavigate();
  return (
    <>
      <BackLink to="/serien">Serien</BackLink>
      <PageHeader title="Serie anlegen" />
      <SeriesForm
        initialValues={EMPTY_SERIES_FORM}
        submitLabel="Serie speichern"
        onSubmit={async (input) => {
          const id = await createSeries(input);
          navigate(`/serien/${id}`, { replace: true });
        }}
      />
    </>
  );
}
