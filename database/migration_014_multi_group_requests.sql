-- Keep legacy single-group records and clients working without rewriting history.
ALTER TABLE blood_requests ADD COLUMN blood_groups TEXT[];
ALTER TABLE blood_requests ADD CONSTRAINT blood_requests_selected_groups CHECK (
  blood_groups IS NULL OR (
    cardinality(blood_groups) BETWEEN 1 AND 8
    AND blood_groups <@ ARRAY['A+','A-','B+','B-','AB+','AB-','O+','O-']::TEXT[]
    AND array_position(blood_groups, NULL) IS NULL
    AND blood_group = blood_groups[1]
  )
);
