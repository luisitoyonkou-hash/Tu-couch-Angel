import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const BACKEND_URL = "https://tu-couch-angel.onrender.com";

function limpiarLinea(linea) {
  return linea
    .replace(/\*\*/g, "")
    .replace(/^\s*[-*]\s+/, "• ")
    .trim();
}

function parsearSecciones(texto) {
  if (!texto) return [];
  const normalizado = texto
    .replace(/\r\n/g, "\n")
    .replace(/\s+(#{1,4}\s+)/g, "\n$1")
    .replace(/\s+\*\s+(?=[A-ZÁÉÍÓÚÑ0-9\uD83C-\uDBFF])/g, "\n• ")
    .replace(/^---+$/gm, "")
    .trim();

  const lineas = normalizado.split("\n");
  const bloques = [];
  let bloqueActual = { titulo: null, items: [] };

  for (const rawLine of lineas) {
    const limpia = rawLine.trim();
    if (!limpia) continue;

    const matchHeading = limpia.match(/^(?:#{1,4}\s+|\*\*)?(.+?)(?:\*\*)?:?$/);
    const esTituloConEmoji =
      /^[\uD800-\uDBFF\uDC00-\uDFFF🔥⚡🥗🍽️📊💡✅📌🎯💪🧠🌿]/u.test(limpia) &&
      limpia.length <= 90;
    const esEncabezadoMarkdown = /^#{1,4}\s+/.test(limpia);

    if (esEncabezadoMarkdown || (esTituloConEmoji && matchHeading)) {
      if (bloqueActual.titulo || bloqueActual.items.length > 0) {
        bloques.push(bloqueActual);
      }
      const tituloLimpio = limpiarLinea(limpia.replace(/^#{1,4}\s+/, ""));
      bloqueActual = { titulo: tituloLimpio, items: [] };
    } else {
      bloqueActual.items.push(limpiarLinea(limpia));
    }
  }

  if (bloqueActual.titulo || bloqueActual.items.length > 0) {
    bloques.push(bloqueActual);
  }

  return bloques;
}

export default function App() {
  const camaraInputRef = useRef(null);
  const galeriaInputRef = useRef(null);

  const [mensaje, setMensaje] = useState("");
  const [historial, setHistorial] = useState([]);
  const [respuestaTexto, setRespuestaTexto] = useState(
    "¡Hola! Soy Ángel, tu ornitorrinco azul biofluorescente. Escríbeme o súbeme una foto de tu comida y te respondo por temas 🔥"
  );
  const [cargando, setCargando] = useState(false);
  const [fotoFile, setFotoFile] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);

  const alSeleccionarFoto = (event) => {
    const archivo = event?.target?.files?.[0];
    if (!archivo) return;
    setFotoFile(archivo);
    setFotoPreview(URL.createObjectURL(archivo));
  };

  const quitarFoto = () => {
    setFotoFile(null);
    setFotoPreview(null);
    if (camaraInputRef.current) {
      camaraInputRef.current.value = "";
    }
    if (galeriaInputRef.current) {
      galeriaInputRef.current.value = "";
    }
  };

  const enviarConsulta = async () => {
    if ((!mensaje.trim() && !fotoFile) || cargando) return;

    const textoUsuario = mensaje.trim();
    const fotoActual = fotoFile;
    setCargando(true);

    try {
      if (fotoActual) {
        const formData = new FormData();
        formData.append("imagen", fotoActual, fotoActual.name || "comida.jpg");
        formData.append("edad", "25");
        formData.append("peso", "70.0");
        formData.append(
          "objetivo",
          textoUsuario || "Estar saludable y con más energía"
        );

        const res = await fetch(`${BACKEND_URL}/escaner-comida`, {
          method: "POST",
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.detail || "No se pudo analizar la foto.");
        }

        const salida = data.respuesta || "No pude analizar la imagen.";
        setRespuestaTexto(salida);
        setMensaje("");
        quitarFoto();
      } else {
        const nuevoHistorial = [
          ...historial,
          { rol: "user", texto: textoUsuario },
        ];

        const res = await fetch(`${BACKEND_URL}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mensaje: textoUsuario,
            historial: nuevoHistorial,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.detail || "No se pudo obtener respuesta.");
        }

        const salida = data.respuesta || "No recibí respuesta de Ángel.";
        setRespuestaTexto(salida);
        setHistorial([...nuevoHistorial, { rol: "model", texto: salida }]);
        setMensaje("");
      }
    } catch (error) {
      setRespuestaTexto(
        error?.message || "Hubo un problema al conectar con Ángel."
      );
    } finally {
      setCargando(false);
    }
  };

  const bloques = parsearSecciones(respuestaTexto);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.titulo}>Tu Couch Angel 🔥</Text>
        <Text style={styles.subtitulo}>
          Ornitorrinco azul biofluorescente
        </Text>

        <View style={styles.tarjetaRespuesta}>
          {bloques.map((bloque, idx) => (
            <View key={idx} style={styles.bloque}>
              {bloque.titulo ? (
                <Text style={styles.subtituloRespuesta}>{bloque.titulo}</Text>
              ) : null}
              <View style={styles.listaBloques}>
                {bloque.items.map((item, itemIdx) => (
                  <Text key={itemIdx} style={styles.textoRespuesta}>
                    {item}
                  </Text>
                ))}
              </View>
            </View>
          ))}
        </View>

        {React.createElement("input", {
          ref: camaraInputRef,
          type: "file",
          accept: "image/*",
          capture: "environment",
          style: { display: "none" },
          onChange: alSeleccionarFoto,
        })}

        {React.createElement("input", {
          ref: galeriaInputRef,
          type: "file",
          accept: "image/*",
          style: { display: "none" },
          onChange: alSeleccionarFoto,
        })}

        <View style={styles.filaFoto}>
          <TouchableOpacity
            style={styles.botonFoto}
            onPress={() => camaraInputRef.current?.click()}
          >
            <Text style={styles.textoBotonFoto}>
              {fotoFile ? "Cambiar con cámara" : "Tomar foto"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.botonFoto}
            onPress={() => galeriaInputRef.current?.click()}
          >
            <Text style={styles.textoBotonFoto}>
              {fotoFile ? "Cambiar de galería" : "Elegir foto"}
            </Text>
          </TouchableOpacity>

          {fotoFile ? (
            <TouchableOpacity
              style={styles.botonQuitar}
              onPress={quitarFoto}
            >
              <Text style={styles.textoBotonQuitar}>Quitar</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {fotoPreview ? (
          <Image source={{ uri: fotoPreview }} style={styles.vistaPrevia} />
        ) : null}

        <TextInput
          style={styles.input}
          placeholder="Escribe tu mensaje para Ángel..."
          placeholderTextColor="#64748b"
          value={mensaje}
          onChangeText={setMensaje}
        />

        <TouchableOpacity
          style={styles.boton}
          onPress={enviarConsulta}
          disabled={cargando}
        >
          {cargando ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.textoBoton}>Enviar a Ángel</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0f9ff",
  },
  content: {
    padding: 20,
    maxWidth: 860,
    width: "100%",
    alignSelf: "center",
  },
  titulo: {
    fontSize: 30,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 4,
  },
  subtitulo: {
    fontSize: 16,
    color: "#0284c7",
    marginBottom: 16,
    fontWeight: "600",
  },
  tarjetaRespuesta: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#bae6fd",
  },
  bloque: {
    marginBottom: 12,
  },
  subtituloRespuesta: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#0369a1",
    marginBottom: 6,
  },
  listaBloques: {
    gap: 4,
  },
  textoRespuesta: {
    fontSize: 15,
    lineHeight: 22,
    color: "#1e293b",
  },
  filaFoto: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
    flexWrap: "wrap",
  },
  botonFoto: {
    backgroundColor: "#e0f2fe",
    borderWidth: 1,
    borderColor: "#0284c7",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  textoBotonFoto: {
    color: "#0369a1",
    fontWeight: "600",
    fontSize: 14,
  },
  botonQuitar: {
    backgroundColor: "#fee2e2",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  textoBotonQuitar: {
    color: "#b91c1c",
    fontWeight: "600",
    fontSize: 14,
  },
  vistaPrevia: {
    width: "100%",
    height: 220,
    borderRadius: 12,
    marginBottom: 12,
    resizeMode: "cover",
  },
  input: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: "#0f172a",
    marginBottom: 12,
  },
  boton: {
    backgroundColor: "#0284c7",
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  textoBoton: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
  },
});