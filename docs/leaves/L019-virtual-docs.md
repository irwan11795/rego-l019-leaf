# L019-virtual-docs

Virtual documents: a ref that stops above rules reads a package as an object, the extent of its rule-tree
node, an object of every child's document. A child holding rules contributes its rule set's value, a
function contributes nothing, and an undefined rule is left out; a child holding no rules contributes its
own extent, so an empty package is `{}`.

A ref whose next segment is an unbound variable ranges over that extent merged over the base document at
the same path: every key of either document binds the variable, the virtual document's value standing
where both hold the key, and the rest of the ref walks on from the child node and the base child together.
A bound segment is dynamic dispatch: it names the child node by its value, exactly as a written segment
does.
