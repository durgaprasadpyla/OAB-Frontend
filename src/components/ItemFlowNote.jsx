// The item an operation takes from the operation before it, and the item it makes
// (client route-flow note): "Takes A31048/PRINTING → makes A31048/LAMINATION". Read-only: the codes
// come from the route, so nobody types them and they are not part of the saved BOM.
export default function ItemFlowNote({ inputs, output }) {
  const from = Array.isArray(inputs) ? inputs : [];
  if (!from.length && !output) return null;
  return (
    <div className="item-flow" aria-label="Item flow">
      {from.length > 0 && <>
        <span>From previous operation</span>
        {from.map((c) => <b key={c} className="item-flow-code">{c}</b>)}
        <span aria-hidden="true">→</span>
      </>}
      {output && <><span>{from.length ? 'makes' : 'Makes'}</span><b className="item-flow-code out">{output}</b></>}
    </div>
  );
}
