import { TreeWorkspace } from "@/components/tree/tree-workspace";

export const instant = false;

export default async function TreePage({
  params,
}: {
  params: Promise<{ treeId: string }>;
}) {
  const { treeId } = await params;
  return <TreeWorkspace treeId={treeId} />;
}
