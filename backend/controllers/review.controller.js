import {notify} from '../utils/notifications.js';
import Review from '../models/Review.model.js'
import Booking from '../models/Booking.model.js';



//POST /api/reviews
export const createReview = async(req, res)=>{
    try{
        const{bookingId, rating, comment}=req.body;
        const reviewerId = req.user._id;

        if (typeof bookingId !== 'string' || !/^[a-f0-9]{24}$/i.test(bookingId) ||
            !Number.isInteger(Number(rating)) || rating < 1 || rating > 5 ||
            (comment != null && typeof comment !== 'string')) {
            return res.status(400).json({message: 'Invalid review details'});
        }
        const booking = await Booking.findById(bookingId);
        if(!booking){
            return res.status(404).json({message: 'Session booking not found'});
        }
        const isTeacher = booking.teacher.toString()===reviewerId.toString();
        if (!isTeacher && String(booking.learner) !== String(reviewerId)) {
            return res.status(403).json({message: 'Only participants can review this session'});
        }
        if (booking.status !== 'completed') {
            return res.status(409).json({message: 'Session must be completed before review'});
        }
        const revieweeId = isTeacher? booking.learner: booking.teacher;

        const alreadyReviewed = await Review.findOne({booking: bookingId, reviewer: reviewerId});
        if(alreadyReviewed){
            return res.status(400).json({ message: 'You have already reviewed this session' });
        }

        const review= await Review.create({
            booking:bookingId,
            reviewer: reviewerId,
            reviewee: revieweeId,
            rating: Number(rating),comment,
        });
        await notify(req.app.get('io'),revieweeId,'review','Left a review of your session.',reviewerId);
        res.status(201).json(review);
    }catch(err){
        if (err.code === 11000) return res.status(409).json({message:'Already reviewed'});
        res.status(500).json({message: err.message});
    }
};


//get al reviews received by a specific user profile
//GET /api/reviews/user/:userId
export const getUserReviews = async(req,res) => {
    try{
        const reviews = await Review.find({reviewee: req.params.userId})
                        .populate('reviewer', 'name')
                        .sort({createdAt: -1});

            res.json(reviews);
    }catch(err){
        res.status(500).json({message: err.message});
    }
};
