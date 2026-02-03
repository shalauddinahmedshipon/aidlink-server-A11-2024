require('dotenv').config()
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const jwt =require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY)

const app = express();
const port = process.env.PORT || 9000 ;


// middleware 
app.use(express.json());
app.use(cors({
  origin: [
  "https://aidlink-9ea7d.web.app",
   "https://aidlink-9ea7d.firebaseapp.com",
   "http://localhost:5173",
     ],
     credentials:true
}))
app.use(bodyParser.json());
app.use(cookieParser());


// jwt middleware
const verifyToken =(req,res,next)=>{
  const token = req.cookies.token;
          console.log("token is :",token);
          if(!token)return res.status(401).send({message:'unauthorized-access'})
          if(token){
            jwt.verify(token,process.env.ACCESS_TOKEN_SECRET,(err,decoded)=>{
              if(err){
                return res.status(401).send({message:'unauthorized-access'})
              }
              console.log(decoded);
              req.user = decoded;
              next();
            })
          }



}


// mongodb 


const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.tkh65wh.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {

    const postCollection = client.db('volunteer').collection('volunteerPost');
    const requestCollection = client.db('volunteer').collection('volunteerRequest');
    const donationCollection = client.db('volunteer').collection('donation');
    const paymentCollection = client.db('volunteer').collection('payment');


      // Token generate 
app.post('/jwt',async(req,res)=>{
  const email = req.body;
  const token = jwt.sign(email,process.env.ACCESS_TOKEN_SECRET,{expiresIn:'1day'});
  res.cookie('token',token,{
    httpOnly:true,
    secure:process.env.NODE_ENV === 'production',
    sameSite:process.env.NODE_ENV === 'production'?'none':'strict'
  }).send({success:true})
})
 
      // Clear token on logout 
app.get('/logout',(req,res)=>{
  res.clearCookie('token',{
    httpOnly:true,
    secure:process.env.NODE_ENV === 'production',
    sameSite:process.env.NODE_ENV === 'production'?'none':'strict',
    maxAge:0
  }).send({success:true})
})



       


    // create volunteer post 
    app.post('/posts', async (req, res) => {
      const post = req.body;
      console.log(post);
      const result = await postCollection.insertOne(post);
      res.send(result);
  });


    //  get volunteer Need now posts 
    app.get('/posts', async (req, res) => {
     
      const cursor = postCollection.find().limit(6).sort({
        deadline: 1});
      const result = await cursor.toArray();
      res.send(result);
  })


      //  get for need volunteer all post 
      app.get('/all-posts', async (req, res) => {
     
        const cursor = postCollection.find();
        const result = await cursor.toArray();
        res.send(result);
    })

        //  get my volunteer need post by email 
        app.get('/post',verifyToken, async (req, res) => {
          const tokenEmail = req.user.email;
          const email = req.query.email;
          console.log(tokenEmail);
          console.log(req.query.email);
          if(tokenEmail !== email){
            return res.status(403).send({message:'forbidden-access'})
          }
          const  query = { ownerEmail: req.query.email }
          console.log(query);
          const result = await postCollection.find(query).toArray();
          res.send(result);
      })    
     
      //  get volunteer single post by id 
      app.get('/posts/:id', async (req, res) => {
        const id = req.params.id;
        console.log(id);
        const query = { _id: new ObjectId(id) }
        const result = await postCollection.findOne(query);
        res.send(result);
    })

      //  delete my volunteer needed post 
      app.delete('/posts/:id', async (req, res) => {
        const id = req.params.id;
        console.log(id);
        const query = { _id: new ObjectId(id) }
        const result = await postCollection.deleteOne(query);
        res.send(result);
    })    


          // Updated Need volunteer post 
    app.put('/posts/:id', async (req, res) => {
      const id = req.params.id
      const postData = req.body
      const query = { _id: new ObjectId(id) }
      const options = { upsert: true }
      const updateDoc = {
        $set: {
          ...postData
        },
      }
      const result = await postCollection.updateOne(query, updateDoc, options)
      res.send(result)
    })

      // get volunteer need post by search,filter functionality and pagination
      
    app.get('/all-post', async (req, res) => {
      const size = parseInt(req.query.size)
      const page = parseInt(req.query.page) - 1
      const filter = req.query.filter
      const sort = req.query.sort
      const search = req.query.search
     

      let query = {
        postTitle: { $regex: search, $options: 'i' },
      }
      if (filter) query.category = filter
      let options = {}
      if (sort) options = { sort: { deadline: sort === 'asc' ? 1 : -1 } }
      const result = await postCollection
        .find(query, options)
        .skip(page * size)
        .limit(size)
        .toArray()

      res.send(result)
    })

    // Get all need volunteer post  count 
    app.get('/posts-count', async (req, res) => {
      const filter = req.query.filter
      const search = req.query.search
      let query = {
        postTitle: { $regex: search, $options: 'i' },
      }
      if (filter) query.category = filter
      const count = await postCollection.countDocuments(query)

      res.send({ count })
    })









                    //  volunteer Request 

            // create be a volunteer request 
     app.post('/request', async (req, res) => {
              const request = req.body;
              console.log(request);
              const result = await requestCollection.insertOne(request);
           
                //  update no of volunteer 
      const query = { _id : new ObjectId(request.postId) }
      console.log(query);          
      const updateDoc = {
        $inc: { numOfVolunteerNeeded: -1 }
      }
      
      const updateVolunteerNeedCount = await postCollection.updateOne(query, updateDoc)
      console.log(updateVolunteerNeedCount)
      res.send(result)
          });      


              //  get my volunteer request post by email 
              app.get('/request',verifyToken, async (req, res) => {
                console.log(req.query.email);
                const email = req.query.email;
                const tokenEmail = req.user.email;
                if(tokenEmail !== email){
                  return res.status(403).send({message:'forbidden-access'})
                }
                const  query = { 
                  volunteerEmail
                  : req.query.email }
                console.log(query);
                const result = await requestCollection.find(query).toArray();
                res.send(result);
            })  
            
        
            //  delete my volunteer Request 
            app.delete('/request/:id', async (req, res) => {
              const id = req.params.id;
              console.log(id);
              const query = { _id: new ObjectId(id) }
              const result = await requestCollection.deleteOne(query);
              res.send(result);
          })    
          
          
          // donation payment related api 
          
          app.post("/donation/create-payment-intent", async (req, res) => {
            const { donation } = req.body;
            const amount = parseInt(donation*100);
            console.log(amount)
            const paymentIntent = await stripe.paymentIntents.create({
              amount: 100,
              currency: "usd",
              payment_method_types:['card']
            });
          
            res.send({
              clientSecret: paymentIntent.client_secret,
            });
          });


            
   app.post('/donation',async(req,res)=>{
    const donation = req.body;
    const result = await donationCollection.insertOne(donation);
    res.send(result);
   }) 
       
   app.get('/donation',async(req,res)=>{
    const email = req.query.email;
     const query = {email:email};
    
    const result = await donationCollection.find(query).toArray();
    res.send(result);
   })

   app.delete('/donation',async(req,res)=>{
    const email = req.query.email;
    const query = {email:email};
    const result = await donationCollection.deleteMany(query);
    res.send(result);
   })
         
   
   app.post('/payments',async(req,res)=>{
    const payment = req.body;
    console.log('payment info',payment)
    const paymentResult = await paymentCollection.insertOne(payment);
   
    res.send(paymentResult);
  })
   
  app.get('/payments',async(req,res)=>{
    const email = req.query.email;
    
    const query = {email:email}
    console.log(query)
    const result = await paymentCollection.find(query).toArray();
    res.send(result);
   })
      


    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();
    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);





app.get('/',(req,res)=>{
  res.send("AidLink  IS RUNNING ")
})
app.listen(port,()=>{
  console.log(`The server running port on ${port}`)
})