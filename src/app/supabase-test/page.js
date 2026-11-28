// "use client";

// import { useEffect, useState } from "react";
// import { supabase } from "../../lib/supabase";

// export default function SupabaseTest() {
//   const [message, setMessage] = useState("Testing connection...");

//   useEffect(() => {
//     async function testConnection() {
//       const { data, error } = await supabase
//         .from("movies")
//         .select("*")
//         .limit(1);

//       if (error) {
//         console.error("Supabase error:", error);
//         setMessage(`Connection failed: ${error.message}`);
//         return;
//       }

//       console.log("Supabase response:", data);
//       setMessage("Supabase connection successful!");
//     }

//     testConnection();
//   }, []);

//   return (
//     <main style={{ padding: "40px" }}>
//       <h1>Supabase Connection Test</h1>
//       <p>{message}</p>
//     </main>
//   );
// }


"use client";

import { useEffect, useState } from "react";
import { getSupabaseDiscussions } from "../../lib/spacesSupabase";

export default function SupabaseTest() {
  const [message, setMessage] = useState("Testing discussions query...");
  const [discussions, setDiscussions] = useState([]);

  useEffect(() => {
    async function testDiscussions() {
      const { data, error } = await getSupabaseDiscussions();

      if (error) {
        console.error("Discussion query failed:", error);
        setMessage(`Query failed: ${error.message}`);
        return;
      }

      console.log("Supabase discussions:", data);
      setDiscussions(data);
      setMessage(`Success! Retrieved ${data.length} discussions.`);
    }

    testDiscussions();
  }, []);

  return (
    <main style={{ padding: "40px", color: "white" }}>
      <h1>Supabase Discussions Test</h1>
      <p>{message}</p>

      {discussions.map((discussion) => (
        <div key={discussion.id} style={{ marginTop: "20px" }}>
          <h3>{discussion.title}</h3>
          <p>{discussion.content}</p>
          <p>
            Movie: {discussion.movie || "General"} |
            Author: {discussion.author}
          </p>
          <p>
            Comments: {discussion.replies} |
            Interested: {discussion.interested}
          </p>
        </div>
      ))}
    </main>
  );
}
