import mongoose from 'mongoose';

// Balances are stored as integer paise (1 rupee = 100 paise) so we never
// accumulate floating point error.
const accountSchema = new mongoose.Schema(
  {
    vpa: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    balancePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  },
  { timestamps: true }
);

export default mongoose.models.Account || mongoose.model('Account', accountSchema);
