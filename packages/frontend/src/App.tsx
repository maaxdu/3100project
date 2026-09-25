import { useEffect } from "react";
import { supabase } from "./supabaseClient"; // Make sure this path points to your client file

function App() {
  useEffect(() => {
    async function checkConnection() {
      console.log("Testing Supabase connection...");
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.error("❌ Supabase error:", error.message);
      } else {
        console.log("✅ Supabase Connected. Session data:", data);
      }
    }

    checkConnection();
  }, []);

  return <h1>StudySync</h1>;
}

export default App;
