// Cómo usar la API desde un front. Copiá este archivo a tu proyecto y traé lo que necesites:
//   import { listar, crear } from "./ejemplos.js";
// Todas devuelven una promesa. Si algo sale mal, el error trae el motivo que dio la API.

const API = "http://localhost:3000";

async function pedir(ruta, { metodo = "GET", clave, datos } = {}) {
  const respuesta = await fetch(API + ruta, {
    method: metodo,
    headers: {
      ...(clave && { Authorization: `Bearer ${clave}` }),
      ...(datos && { "Content-Type": "application/json" })
    },
    body: datos && JSON.stringify(datos)
  });
  if (respuesta.status === 204) return undefined;
  const contenido = await respuesta.json();
  if (!respuesta.ok) throw new Error(contenido.error);
  return contenido;
}

export const listar = (buscar = "") => pedir(`/productos?buscar=${encodeURIComponent(buscar)}`);
export const leer = id => pedir(`/productos/${id}`);

// Estas tres piden la clave. No la escribas en el front: quien abra la página la puede ver.
// Que la escriba la persona, o que el pedido lo haga tu servidor.
export const crear = (producto, clave) => pedir("/productos", { metodo: "POST", clave, datos: producto });
export const cambiar = (id, cambios, clave) => pedir(`/productos/${id}`, { metodo: "PATCH", clave, datos: cambios });
export const borrar = (id, clave) => pedir(`/productos/${id}`, { metodo: "DELETE", clave });

// El precio viaja en centavos. Para mostrarlo:
export const pesos = centavos => (centavos / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });

/* En React:

function Productos() {
  const [productos, setProductos] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    listar().then(setProductos, e => setError(e.message));
  }, []);

  if (error) return <p role="alert">{error}</p>;
  return <ul>{productos.map(p => <li key={p.id}>{p.nombre}: {pesos(p.precio)}</li>)}</ul>;
}
*/
