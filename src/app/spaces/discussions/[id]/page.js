import { notFound } from "next/navigation";

import DiscussionDetail from "../../../../components/DiscussionDetail";
import { getSpacesItem } from "../../../../lib/spaces";

export default async function SpacesDiscussionPage({ params }) {
  const { id } = await params;

  // Discussion IDs must be positive integers.
  if (!/^[1-9]\d*$/.test(String(id))) {
    notFound();
  }

  const initialItem = getSpacesItem("discussion", id);

  return (
    <DiscussionDetail
      id={id}
      initialItem={initialItem}
    />
  );
}