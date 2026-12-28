import mongoose from "mongoose";
const reviewSchema = new mongoose.Schema({

    booking:{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Booking',
        required: true,
    },
    reviewer:{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    reviewee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    rating:{
        type: Number,
        required: true,
        min: 1,
        max:5
    },
    comment:{
        type: String,
        trim: true,
    },

}, {timestamps: true});


reviewSchema.index({ booking: 1, reviewer: 1 }, { unique: true });

reviewSchema.index({ updatedAt: 1 });
reviewSchema.index({ reviewee: 1 });
const Review = mongoose.model('Review', reviewSchema);
export default Review;