const express = require("express");
const cors = require("cors");
const multer = require("multer");
const admin = require("./db/firebaseConfig").firebaseAdmin;
const app = express();
const port = 2026;

// ---------------- MIDDLEWARE ----------------
app.use(cors());
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
});


// ---------------- FIREBASE ----------------
const realtimeDatabase = admin.database();
const firestore = admin.firestore();

// ---------------- ADMIN API ----------------
app.get("/api/admin", async (req, res) => {
  try {
    const ref = realtimeDatabase.ref("adminlogin");
    const snapshot = await ref.once("value");

    if (!snapshot.exists()) {
      return res.status(404).json({ message: "No data found" });
    }

    res.status(200).json(snapshot.val());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


//signup apis
app.post("/api/signup", async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    // Validation: only name, phone, password are required
    if (!name || !phone || !password) {
      return res.status(400).json({ message: "Name, phone, and password are required" });
    }

    // Generate unique ID
    const userRef = realtimeDatabase.ref("users").push();

    const userData = {
      id: userRef.key,
      name,
      phone,
      password, // ⚠️ For production, hash this
      createdAt: new Date().toISOString(),
    };

    // Only add email if provided
    if (email && email.trim() !== "") {
      userData.email = email.trim();
    }

    // Save to DB
    await userRef.set(userData);

    res.status(201).json({
      message: "User registered successfully",
      userId: userRef.key,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
});

app.get("/users", async (req, res) => {
  try {
    // Reference to users node
    const usersRef = realtimeDatabase.ref("users");

    // Get snapshot of data
    const snapshot = await usersRef.once("value");

    const usersData = snapshot.val();

    // Convert object to array (if data exists)
    const usersArray = usersData
      ? Object.values(usersData)
      : [];

    res.status(200).json({
      message: "Users fetched successfully",
      users: usersArray,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
});




// ---------------- CATEGORY REF ----------------
const categoryRef = realtimeDatabase.ref("categories");

// ---------------- CATEGORY APIs ----------------
app.post("/categories", async (req, res) => {
  try {
    const { name } = req.body;
    const newRef = categoryRef.push();
    await newRef.set({ name });
    res.json({ id: newRef.key, name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/categories", async (req, res) => {
  try {
    const snapshot = await categoryRef.once("value");
    const data = snapshot.val() || {};

    const categories = Object.keys(data).map((id) => ({
      id,
      ...data[id],
    }));

    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/categories/:id", async (req, res) => {
  try {
    const { name } = req.body;
    await categoryRef.child(req.params.id).update({ name });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete("/categories/:id", async (req, res) => {
  try {
    await categoryRef.child(req.params.id).remove();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// ================= COURSES =================

// Add Course (Firestore + Base64 Image)

app.post("/courses", upload.single("image"), async (req, res) => {
  try {
    const { categoryId, courseName, description, fees } = req.body;

    if (!categoryId || !courseName || !description || !fees) {
      return res.status(400).json({ error: "All fields required" });
    }

    let base64Image = null;

    if (req.file) {
      base64Image = req.file.buffer.toString("base64");
    }

    const courseData = {
      categoryId,
      courseName,
      description,
      fees: Number(fees),
      image: base64Image,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    const docRef = await firestore
      .collection("courses")
      .add(courseData);

    res.status(201).json({
      id: docRef.id,
      course: courseData,
      message: "Course added",
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
  app.use("/uploads", express.static("uploads"));

});

// Get All Courses
app.get("/courses", async (req, res) => {
  try {
    const snap = await firestore.collection("courses").get();

    const courses = [];

    snap.forEach((doc) => {
      courses.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    res.json(courses);
  } catch (err) {
    res.status(500).json({ error: "Fetch failed" });
  }
});

// Delete Course
app.delete("/courses/:id", async (req, res) => {
  try {
    await firestore
      .collection("courses")
      .doc(req.params.id)
      .delete();

    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ error: "Delete failed" });
  }
});

app.use("/uploads", express.static("uploads"));



/// ---------------- NOTIFICATION REF ----------------
const notificationRef = realtimeDatabase.ref("notifications");

// ---------------- NOTIFICATION APIs ----------------

// GET notifications (for user & admin)
app.get("/notifications", async (req, res) => {
  try {
    const snapshot = await notificationRef.once("value");
    const data = snapshot.val() || {};

    const notifications = Object.keys(data).map((id) => ({
      id,
      ...data[id],
    }));

    res.json(notifications.reverse());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST notification (admin adds)
app.post("/notifications", async (req, res) => {
  try {
    const { title } = req.body;

    if (!title) {
      return res.status(400).json({ error: "Title required" });
    }

    const newNotification = {
      title,
      createdAt: new Date().toISOString(), // ✅ date & time
    };

    const newRef = notificationRef.push();
    await newRef.set(newNotification);

    res.status(201).json({
      id: newRef.key,
      ...newNotification,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE notification
app.delete("/notifications/:id", async (req, res) => {
  try {
    await notificationRef.child(req.params.id).remove();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});






/// ---------------- HELP REQUEST API ----------------

// Upload config
const helpUpload = multer({
  storage: multer.memoryStorage(),
});

// POST - Create help request
app.post(
  "/api/concerns",
  helpUpload.single("screenshot"),
  async (req, res) => {
    try {
      const { username, phone, email, concern } = req.body;

      if (!username || !phone || !email || !concern) {
        return res.status(400).json({ error: "All fields required" });
      }

      let screenshotBase64 = null;

      if (req.file) {
        screenshotBase64 = req.file.buffer.toString("base64");
      }

      const newConcern = {
        username,
        phone,
        email,
        concern,
        screenshot: screenshotBase64,
        status: "pending",
        reason: "",
        createdAt: Date.now(),
      };

      const ref = realtimeDatabase.ref("concerns").push();

      await ref.set(newConcern);

      res.status(201).json({
        success: true,
        id: ref.key,
        message: "Request submitted",
      });
    } catch (err) {
      console.error("POST ERROR:", err);
      res.status(500).json({ error: err.message });
    }
  }
);

// GET - All concerns
app.get("/api/concerns", async (req, res) => {
  try {
    const snapshot = await realtimeDatabase.ref("concerns").once("value");

    const data = snapshot.val() || {};

    const list = Object.keys(data).map((id) => ({
      id,
      ...data[id],
    }));

    list.sort((a, b) => b.createdAt - a.createdAt);

    res.json(list);
  } catch (err) {
    console.error("GET ERROR:", err);
    res.status(500).json({ error: err.message });
  }
});

// PUT - Update status (resolve / reject)
app.put("/api/concerns/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reason } = req.body;

    if (!status) {
      return res.status(400).json({ error: "Status required" });
    }

    const updateData = {
      status,
      updatedAt: Date.now(),
    };

    if (reason) updateData.reason = reason;

    await realtimeDatabase.ref(`concerns/${id}`).update(updateData);

    res.json({
      success: true,
      message: "Status updated",
    });
  } catch (err) {
    console.error("PUT ERROR:", err);
    res.status(500).json({ error: err.message });
  }
});


//signup apis
app.post("/api/signup", async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    // Validation: only name, phone, password are required
    if (!name || !phone || !password) {
      return res.status(400).json({ message: "Name, phone, and password are required" });
    }

    // Generate unique ID
    const userRef = realtimeDatabase.ref("users").push();

    const userData = {
      id: userRef.key,
      name,
      phone,
      password, // ⚠️ For production, hash this
      createdAt: new Date().toISOString(),
    };

    // Only add email if provided
    if (email && email.trim() !== "") {
      userData.email = email.trim();
    }

    // Save to DB
    await userRef.set(userData);

    res.status(201).json({
      message: "User registered successfully",
      userId: userRef.key,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
});

app.get("/users", async (req, res) => {
  try {
    // Reference to users node
    const usersRef = realtimeDatabase.ref("users");

    // Get snapshot of data
    const snapshot = await usersRef.once("value");

    const usersData = snapshot.val();

    // Convert object to array (if data exists)
    const usersArray = usersData
      ? Object.values(usersData)
      : [];

    res.status(200).json({
      message: "Users fetched successfully",
      users: usersArray,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
});



// ---------------- SERVER ----------------
app.listen(port, () => {
  console.log("✅ Server running on port", port);
});